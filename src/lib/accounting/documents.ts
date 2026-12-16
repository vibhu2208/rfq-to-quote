import { Prisma, type DocumentType } from "@prisma/client";
import { AccountingError } from "@/lib/accounting/errors";

type Tx = Prisma.TransactionClient;

const ALLOCATION_MAX_ATTEMPTS = 5;

function formatDocumentNumber(prefix: string, suffix: string, number: bigint, padding: number): string {
  return `${prefix}${number.toString().padStart(padding, "0")}${suffix}`;
}

/** Parse the numeric sequence from a formatted document number (e.g. PI0004 → 4n). */
export function parseDocumentSequence(
  formatted: string,
  prefix: string,
  suffix = ""
): bigint | null {
  if (!formatted.startsWith(prefix)) return null;
  let rest = formatted.slice(prefix.length);
  if (suffix && rest.endsWith(suffix)) {
    rest = rest.slice(0, -suffix.length);
  }
  if (!/^\d+$/.test(rest)) return null;
  return BigInt(parseInt(rest, 10));
}

function isPrismaUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

async function maxIssuedSequenceForGst(
  tx: Tx,
  params: {
    documentType: DocumentType;
    gstRegistrationId: string;
    prefix: string;
    suffix: string;
  }
): Promise<bigint> {
  let rows: { number: string }[] = [];
  switch (params.documentType) {
    case "PROFORMA_INVOICE":
      rows = await tx.proformaInvoice.findMany({
        where: { gstRegistrationId: params.gstRegistrationId, number: { startsWith: params.prefix } },
        select: { number: true },
      });
      break;
    case "TAX_INVOICE":
      rows = await tx.invoice.findMany({
        where: { gstRegistrationId: params.gstRegistrationId, number: { startsWith: params.prefix } },
        select: { number: true },
      });
      break;
    case "CREDIT_NOTE":
    case "DEBIT_NOTE":
      rows = await tx.creditDebitNote.findMany({
        where: { gstRegistrationId: params.gstRegistrationId, number: { startsWith: params.prefix } },
        select: { number: true },
      });
      break;
    default:
      break;
  }

  let max = BigInt(0);
  for (const { number } of rows) {
    const seq = parseDocumentSequence(number, params.prefix, params.suffix);
    if (seq !== null && seq > max) max = seq;
  }
  return max;
}

/**
 * Advance DocumentSeries.nextNumber so the next allocation is above any committed
 * allocation row or issued document for this GST registration (handles legacy rows
 * created before the series counter was kept in sync).
 */
async function ensureSeriesNextNumberAhead(
  tx: Tx,
  series: { id: string; prefix: string; suffix: string; nextNumber: bigint },
  params: { documentType: DocumentType; gstRegistrationId?: string }
): Promise<{ prefix: string; suffix: string; nextNumber: bigint }> {
  const allocMax = await tx.documentNumberAllocation.aggregate({
    where: { seriesId: series.id },
    _max: { number: true },
  });
  let floor = allocMax._max.number ?? BigInt(0);

  if (params.gstRegistrationId) {
    const issuedMax = await maxIssuedSequenceForGst(tx, {
      documentType: params.documentType,
      gstRegistrationId: params.gstRegistrationId,
      prefix: series.prefix,
      suffix: series.suffix,
    });
    if (issuedMax > floor) floor = issuedMax;
  }

  if (series.nextNumber > floor) {
    return series;
  }

  return tx.documentSeries.update({
    where: { id: series.id },
    data: { nextNumber: floor + BigInt(1) },
    select: { prefix: true, suffix: true, nextNumber: true },
  });
}

async function ensureDocumentSeries(
  tx: Tx,
  params: {
    organisationId: string;
    gstRegistrationId?: string;
    fiscalYearId?: string;
    documentType: DocumentType;
    code: string;
    prefix?: string;
  }
) {
  const existing = await tx.documentSeries.findFirst({
    where: {
      organisationId: params.organisationId,
      documentType: params.documentType,
      code: params.code,
      active: true,
    },
  });
  if (existing) return existing;

  return tx.documentSeries.create({
    data: {
      organisationId: params.organisationId,
      gstRegistrationId: params.gstRegistrationId,
      fiscalYearId: params.fiscalYearId,
      documentType: params.documentType,
      code: params.code,
      prefix: params.prefix ?? "",
      padding: 4,
      nextNumber: BigInt(1),
    },
  });
}

export async function allocateDocumentNumber(
  tx: Tx,
  params: {
    organisationId: string;
    gstRegistrationId?: string;
    fiscalYearId?: string;
    documentType: DocumentType;
    seriesCode: string;
    prefix?: string;
    idempotencyKey: string;
    sourceType?: string;
    sourceId?: string;
  }
): Promise<string> {
  const existingAllocation = await tx.documentNumberAllocation.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
  });
  if (existingAllocation) return existingAllocation.formattedNumber;

  const series = await ensureDocumentSeries(tx, {
    organisationId: params.organisationId,
    gstRegistrationId: params.gstRegistrationId,
    fiscalYearId: params.fiscalYearId,
    documentType: params.documentType,
    code: params.seriesCode,
    prefix: params.prefix,
  });

  for (let attempt = 0; attempt < ALLOCATION_MAX_ATTEMPTS; attempt++) {
    const fresh = await tx.documentSeries.findUniqueOrThrow({ where: { id: series.id } });
    const aligned = await ensureSeriesNextNumberAhead(tx, fresh, {
      documentType: params.documentType,
      gstRegistrationId: params.gstRegistrationId,
    });

    const updated = await tx.documentSeries.update({
      where: { id: series.id },
      data: { nextNumber: { increment: BigInt(1) } },
    });

    const allocatedNumber = updated.nextNumber - BigInt(1);
    const formattedNumber = formatDocumentNumber(
      aligned.prefix,
      aligned.suffix,
      allocatedNumber,
      updated.padding
    );

    try {
      await tx.documentNumberAllocation.create({
        data: {
          seriesId: series.id,
          number: allocatedNumber,
          formattedNumber,
          idempotencyKey: params.idempotencyKey,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          committedAt: new Date(),
        },
      });
      return formattedNumber;
    } catch (err) {
      if (isPrismaUniqueViolation(err) && attempt < ALLOCATION_MAX_ATTEMPTS - 1) {
        continue;
      }
      if (isPrismaUniqueViolation(err)) {
        throw new AccountingError(
          "Could not allocate a unique document number. Please try again.",
          "DOCUMENT_NUMBER_COLLISION",
          409
        );
      }
      throw err;
    }
  }

  throw new AccountingError(
    "Could not allocate a unique document number. Please try again.",
    "DOCUMENT_NUMBER_COLLISION",
    409
  );
}

export async function allocatePaymentNumber(
  tx: Tx,
  organisationId: string,
  idempotencyKey: string
): Promise<string> {
  const count = await tx.payment.count({ where: { organisationId } });
  const formatted = `RCP-${String(count + 1).padStart(5, "0")}`;

  const clash = await tx.payment.findFirst({
    where: { organisationId, number: formatted },
  });
  if (clash) {
    throw new AccountingError("Payment number collision; retry.", "PAYMENT_NUMBER_COLLISION", 409);
  }

  void idempotencyKey;
  return formatted;
}

export async function allocateJournalNumber(
  tx: Tx,
  legalEntityId: string,
  idempotencyKey: string
): Promise<string> {
  const existing = await tx.journalEntry.findUnique({
    where: { idempotencyKey },
  });
  if (existing) return existing.number;

  const count = await tx.journalEntry.count({ where: { legalEntityId } });
  return `JV-${String(count + 1).padStart(5, "0")}`;
}

export const DRAFT_INVOICE_NUMBER_PREFIX = "DRAFT-";

export function isDraftInvoiceNumber(number: string): boolean {
  return number.startsWith(DRAFT_INVOICE_NUMBER_PREFIX);
}
