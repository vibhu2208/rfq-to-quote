import { Prisma, type UqcCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getDefaultOrgContext } from "@/lib/accounting/context";
import { allocateNextNumber } from "@/lib/accounting/document-series";
import { ensureOpenPeriod } from "@/lib/accounting/fiscal";
import { findOrCreateCustomerFromBuyer, partyBillingSnapshot } from "@/lib/accounting/parties";
import { calculateDocumentTotals, TAX_RULE_VERSION } from "@/lib/accounting/tax-engine";
import { getStateCode } from "@/lib/accounting/states";
import { toNumber, round2, round4 } from "@/lib/accounting/money";
import { writeAuditEvent } from "@/lib/accounting/audit";
import { recordStockMovement } from "@/lib/accounting/inventory";
import { getAccountBySystemKey, postBalancedJournal } from "@/lib/accounting/journals";
import { AccountingError } from "@/lib/accounting/errors";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import {
  allocateProformaAdvancesToInvoice,
  invoiceBalanceAfterProformaCredit,
} from "@/lib/accounting/proforma-invoice-credit";
import {
  enrichAccountingLinesWithProductHsn,
  resolveInvoiceLineHsn,
} from "@/lib/invoice-display";
import {
  findIssuedSiblingInvoice,
  isProformaFullyPaid,
  pickPrimaryLinkedInvoice,
} from "@/lib/accounting/proforma-detail";
import { resolveInvoiceLedgerDisplay } from "@/lib/accounting/invoice-ledger-balance";

export function isProformaGstNumberUniqueViolation(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }
  const target = err.meta?.target;
  if (!Array.isArray(target)) return false;
  return target.includes("number") && target.includes("gstRegistrationId");
}

function mapUnitToUqc(unit: string): UqcCode {
  const u = unit.trim().toUpperCase();
  const allowed = new Set([
    "BAG","BAL","BDL","BKL","BOU","BOX","BTL","BUN","CAN","CBM","CCM","CMS","CTN","DOZ","DRM","GGR","GMS","GRS","GYD","KGS","KLR","KME","LTR","MLT","MTR","MTS","NOS","PAC","PCS","PRS","QTL","ROL","SET","SQF","SQM","SQY","TBS","TGM","THD","TON","TUB","UGS","UNT","YDS","OTH",
  ]);
  if (u === "PC" || u === "PCS" || u === "PIECE" || u === "PIECES") return "NOS";
  if (allowed.has(u)) return u as UqcCode;
  return "NOS";
}

async function loadQuote(quoteId: string) {
  return prisma.quote.findUniqueOrThrow({
    where: { id: quoteId },
    include: {
      lineItems: { include: { product: true }, orderBy: { sortOrder: "asc" } },
    },
  });
}

const TERMINAL_DOC_STATUSES = ["VOID", "CANCELLED"] as const;

async function findActiveProformaForQuote(quoteId: string) {
  return prisma.proformaInvoice.findFirst({
    where: {
      quoteId,
      status: { notIn: [...TERMINAL_DOC_STATUSES] },
    },
    select: { id: true, number: true, status: true },
    orderBy: { createdAt: "asc" },
  });
}

const CONVERTED_INVOICE_INCLUDE = {
  lines: true,
  party: true,
} as const;

async function findActiveTaxInvoiceForProforma(
  client: Prisma.TransactionClient | typeof prisma,
  proformaId: string
) {
  const invoices = await client.invoice.findMany({
    where: {
      proformaInvoiceId: proformaId,
      status: { notIn: [...TERMINAL_DOC_STATUSES] },
    },
    include: CONVERTED_INVOICE_INCLUDE,
  });
  return pickPrimaryLinkedInvoice(invoices) ?? null;
}

function proformaAlreadyConvertedError(invoice: { id: string; number: string }) {
  return new AccountingError(
    `Tax invoice ${invoice.number} already exists for this proforma.`,
    "PROFORMA_ALREADY_CONVERTED",
    409,
    { invoiceId: invoice.id, invoiceNumber: invoice.number }
  );
}

async function findActiveTaxInvoiceForQuote(quoteId: string, exceptProformaId?: string) {
  return prisma.invoice.findFirst({
    where: {
      status: { notIn: [...TERMINAL_DOC_STATUSES] },
      proformaInvoice: {
        quoteId,
        ...(exceptProformaId ? { id: { not: exceptProformaId } } : {}),
      },
    },
    select: { id: true, number: true, status: true, proformaInvoiceId: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function createProformaFromQuote(quoteId: string, userId?: string) {
  const ctx = await getDefaultOrgContext();
  const [quote, existingProforma, existingTaxInvoice] = await Promise.all([
    loadQuote(quoteId),
    findActiveProformaForQuote(quoteId),
    findActiveTaxInvoiceForQuote(quoteId),
  ]);

  if (existingProforma) {
    throw new AccountingError(
      `This quote already has proforma ${existingProforma.number}. Cancel it before creating another.`,
      "QUOTE_ALREADY_HAS_PROFORMA",
      409
    );
  }

  if (existingTaxInvoice) {
    throw new AccountingError(
      `This quote already has tax invoice ${existingTaxInvoice.number}. Cancel it before creating another document.`,
      "QUOTE_ALREADY_HAS_INVOICE",
      409
    );
  }

  // Resolve fiscal period + party outside the write transaction so pooler
  // latency does not blow the default 5s interactive transaction timeout.
  const [period, party] = await Promise.all([
    ensureOpenPeriod(prisma, {
      organisationId: ctx.organisationId,
      legalEntityId: ctx.legalEntityId,
      date: new Date(),
    }),
    findOrCreateCustomerFromBuyer(prisma, ctx.organisationId, {
      buyerName: quote.buyerName,
      buyerCompany: quote.buyerCompany,
      buyerEmail: quote.buyerEmail,
      buyerPhone: quote.buyerPhone,
      buyerState: quote.buyerState,
      buyerAddress: quote.buyerAddress,
      buyerGstin: quote.buyerGstin || undefined,
    }),
  ]);

  return prisma.$transaction(
    async (tx) => {
      const racingProforma = await tx.proformaInvoice.findFirst({
        where: {
          quoteId,
          status: { notIn: [...TERMINAL_DOC_STATUSES] },
        },
        select: { id: true, number: true, status: true },
        orderBy: { createdAt: "asc" },
      });
      if (racingProforma) {
        throw new AccountingError(
          `This quote already has proforma ${racingProforma.number}. Cancel it before creating another.`,
          "QUOTE_ALREADY_HAS_PROFORMA",
          409
        );
      }

      const racingTaxInvoice = await tx.invoice.findFirst({
        where: {
          status: { notIn: [...TERMINAL_DOC_STATUSES] },
          proformaInvoice: { quoteId },
        },
        select: { id: true, number: true, status: true },
        orderBy: { createdAt: "asc" },
      });
      if (racingTaxInvoice) {
        throw new AccountingError(
          `This quote already has tax invoice ${racingTaxInvoice.number}. Cancel it before creating another document.`,
          "QUOTE_ALREADY_HAS_INVOICE",
          409
        );
      }

      const partyFull = await tx.party.findUniqueOrThrow({
        where: { id: party.id },
        include: { addresses: true },
      });

      const placeOfSupplyCode =
        partyFull.placeOfSupplyCode ||
        getStateCode(quote.buyerState) ||
        ctx.stateCode;

      const calc = calculateDocumentTotals({
        lines: quote.lineItems.map((l) => ({
          qty: toNumber(l.qty),
          unitPrice: toNumber(l.unitPrice),
          taxRate: toNumber(l.taxRate),
          inclusiveAmount: l.taxInclusive
            ? round2(toNumber(l.qty) * toNumber(l.unitPrice))
            : undefined,
        })),
        sellerStateCode: ctx.stateCode,
        placeOfSupplyCode,
        withGst: quote.withGst,
        headerDiscountAmount: toNumber(quote.discountAmount),
        freightAmount: toNumber(quote.deliveryCharge),
        freightTaxable: false,
      });

      const proformaCreateData = (number: string) => ({
        organisationId: ctx.organisationId,
        gstRegistrationId: ctx.gstRegistrationId,
        partyId: party.id,
        quoteId: quote.id,
        number,
        status: "DRAFT" as const,
        issueDate: new Date(),
        placeOfSupplyCode,
        subtotal: calc.subtotal,
        taxAmount: calc.gstAmount,
        total: calc.grandTotal,
        billingSnapshot: partyBillingSnapshot(partyFull),
        terms: { notes: quote.notes, ruleVersion: calc.ruleVersion },
        lines: {
          create: quote.lineItems.map((l, i) => {
            const tl = calc.lines[i];
            return {
              lineNumber: i + 1,
              productId: l.productId,
              description:
                l.aliasName?.trim() ||
                l.description ||
                l.product?.name ||
                "Item",
              hsnCode: resolveInvoiceLineHsn({
                hsnCode: l.hsnCode,
                product: l.product,
              }),
              uqc: mapUnitToUqc(l.unit || l.product?.unit || "pcs"),
              quantity: toNumber(l.qty),
              unitPrice:
                quote.withGst && l.taxInclusive
                  ? round4((toNumber(l.unitPrice) * 100) / (100 + toNumber(l.taxRate)))
                  : toNumber(l.unitPrice),
              taxInclusive: quote.withGst && l.taxInclusive,
              discountAmount: tl.lineDiscount,
              taxableValue: tl.taxableValue,
              taxRate: tl.taxRate,
              cgstAmount: tl.cgstAmount,
              sgstAmount: tl.sgstAmount,
              igstAmount: tl.igstAmount,
              lineTotal: tl.lineTotal,
            };
          }),
        },
      });

      const maxProformaNumberAttempts = 5;
      let proforma;
      for (let attempt = 0; attempt < maxProformaNumberAttempts; attempt++) {
        const { number } = await allocateNextNumber(tx, {
          organisationId: ctx.organisationId,
          gstRegistrationId: ctx.gstRegistrationId,
          documentType: "PROFORMA_INVOICE",
          fiscalYearId: period.fiscalYearId,
          fiscalYearLabel: period.fiscalYearLabel,
          prefix: "PI",
          sourceType: "Quote",
          sourceId: `${quote.id}:${attempt}`,
        });
        try {
          proforma = await tx.proformaInvoice.create({
            data: proformaCreateData(number),
            include: { lines: true, party: true },
          });
          break;
        } catch (err) {
          if (
            isProformaGstNumberUniqueViolation(err) &&
            attempt < maxProformaNumberAttempts - 1
          ) {
            continue;
          }
          if (isProformaGstNumberUniqueViolation(err)) {
            throw new AccountingError(
              "Could not assign a proforma number right now. Please try again in a moment.",
              "PROFORMA_NUMBER_COLLISION",
              409
            );
          }
          throw err;
        }
      }
      if (!proforma) {
        throw new AccountingError(
          "Could not assign a proforma number right now. Please try again in a moment.",
          "PROFORMA_NUMBER_COLLISION",
          409
        );
      }

      await writeAuditEvent({
        organisationId: ctx.organisationId,
        actorUserId: userId,
        action: "PROFORMA_CREATED",
        entityType: "ProformaInvoice",
        entityId: proforma.id,
        after: { number: proforma.number, quoteId },
        tx,
      });

      return proforma;
    },
    { maxWait: 10_000, timeout: 20_000 }
  );
}

export async function issueProforma(proformaId: string, userId?: string) {
  const proforma = await prisma.proformaInvoice.findUniqueOrThrow({
    where: { id: proformaId },
  });
  if (proforma.status !== "DRAFT") throw new Error("Only draft proformas can be issued");

  const updated = await prisma.proformaInvoice.update({
    where: { id: proformaId },
    data: { status: "ISSUED", issuedAt: new Date() },
    include: { lines: true, party: true },
  });

  await writeAuditEvent({
    organisationId: proforma.organisationId,
    actorUserId: userId,
    action: "PROFORMA_ISSUED",
    entityType: "ProformaInvoice",
    entityId: proformaId,
  });

  return updated;
}

async function buildInvoiceFromLines(
  tx: Prisma.TransactionClient,
  opts: {
    ctx: Awaited<ReturnType<typeof getDefaultOrgContext>>;
    partyId: string;
    placeOfSupplyCode: string;
    withGst: boolean;
    discountAmount: number;
    freightAmount: number;
    lines: Array<{
      productId: string | null;
      description: string;
      hsnCode: string | null;
      uqc: UqcCode;
      qty: number;
      unitPrice: number;
      taxRate: number;
      inclusiveAmount?: number;
    }>;
    proformaInvoiceId?: string | null;
    quoteId?: string | null;
    notes?: string;
    userId?: string;
    proformaAmountPaid?: number;
    /** Prefetch outside the write transaction to avoid pooler latency timeouts. */
    period?: Awaited<ReturnType<typeof ensureOpenPeriod>>;
  }
) {
  const period =
    opts.period ??
    (await ensureOpenPeriod(tx, {
      organisationId: opts.ctx.organisationId,
      legalEntityId: opts.ctx.legalEntityId,
      date: new Date(),
    }));

  const { number } = await allocateNextNumber(tx, {
    organisationId: opts.ctx.organisationId,
    gstRegistrationId: opts.ctx.gstRegistrationId,
    documentType: "TAX_INVOICE",
    fiscalYearId: period.fiscalYearId,
    fiscalYearLabel: period.fiscalYearLabel,
    prefix: "INV",
    sourceType: opts.proformaInvoiceId ? "ProformaInvoice" : "Quote",
    sourceId: opts.proformaInvoiceId ?? opts.quoteId ?? undefined,
  });

  const calc = calculateDocumentTotals({
    lines: opts.lines.map((l) => ({
      qty: l.qty,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      inclusiveAmount: l.inclusiveAmount,
    })),
    sellerStateCode: opts.ctx.stateCode,
    placeOfSupplyCode: opts.placeOfSupplyCode,
    withGst: opts.withGst,
    headerDiscountAmount: opts.discountAmount,
    freightAmount: opts.freightAmount,
    freightTaxable: false,
  });

  const partyFull = await tx.party.findUniqueOrThrow({
    where: { id: opts.partyId },
    include: { addresses: true },
  });

  const snapshot = {
    ruleVersion: calc.ruleVersion || TAX_RULE_VERSION,
    seller: {
      name: opts.ctx.tradeName,
      gstin: opts.ctx.gstin,
      stateCode: opts.ctx.stateCode,
    },
    buyer: partyBillingSnapshot(partyFull),
    calc,
  };

  const total = round2(calc.grandTotal);
  const draftBalance = invoiceBalanceAfterProformaCredit(
    total,
    opts.proformaAmountPaid ?? 0,
    "DRAFT"
  );

  const invoice = await tx.invoice.create({
    data: {
      organisationId: opts.ctx.organisationId,
      gstRegistrationId: opts.ctx.gstRegistrationId,
      partyId: opts.partyId,
      proformaInvoiceId: opts.proformaInvoiceId ?? null,
      number,
      status: "DRAFT",
      issueDate: new Date(),
      placeOfSupplyCode: opts.placeOfSupplyCode,
      subtotal: calc.subtotal,
      taxAmount: calc.gstAmount,
      total: calc.grandTotal,
      balanceDue: draftBalance.balanceDue,
      billingSnapshot: partyBillingSnapshot(partyFull),
      immutableSnapshot: snapshot,
      lines: {
        create: opts.lines.map((l, i) => {
          const tl = calc.lines[i];
          return {
            lineNumber: i + 1,
            productId: l.productId,
            description: l.description,
            hsnCode: l.hsnCode,
            uqc: l.uqc,
            quantity: l.qty,
            unitPrice: l.unitPrice,
            discountAmount: tl.lineDiscount,
            taxableValue: tl.taxableValue,
            taxRate: tl.taxRate,
            cgstAmount: tl.cgstAmount,
            sgstAmount: tl.sgstAmount,
            igstAmount: tl.igstAmount,
            lineTotal: tl.lineTotal,
          };
        }),
      },
    },
    include: { lines: true, party: true },
  });

  await writeAuditEvent({
    organisationId: opts.ctx.organisationId,
    actorUserId: opts.userId,
    action: "INVOICE_CREATED",
    entityType: "Invoice",
    entityId: invoice.id,
    after: { number: invoice.number },
    tx,
  });

  return invoice;
}

export async function createTaxInvoiceFromQuote(
  quoteId: string,
  userId?: string,
  opts?: { warehouseId?: string; issue?: boolean }
): Promise<never> {
  void quoteId;
  void userId;
  void opts;
  throw new AccountingError(
    "Direct tax invoices from quotes are disabled. Create and issue a proforma (dummy invoice), record payment, then convert to a tax invoice.",
    "PROFORMA_REQUIRED",
    400
  );
}

export async function recordProformaPayment(
  proformaId: string,
  input: {
    amount: number;
    method?: "CASH" | "BANK_TRANSFER" | "UPI" | "CARD" | "CHEQUE" | "DEMAND_DRAFT" | "OTHER";
    reference?: string;
    paymentDate?: Date;
    userId?: string;
  }
) {
  const amount = round2(input.amount);
  if (amount <= 0) {
    throw new AccountingError("Payment amount must be positive", "INVALID_PAYMENT", 400);
  }

  const proforma = await prisma.proformaInvoice.findUniqueOrThrow({
    where: { id: proformaId },
    include: {
      party: true,
      invoices: {
        where: { status: { notIn: [...TERMINAL_DOC_STATUSES] } },
        select: { id: true, number: true, status: true, createdAt: true },
      },
    },
  });
  if (proforma.status === "CANCELLED" || proforma.status === "VOID") {
    throw new AccountingError("Cannot record payment on a cancelled proforma", "PROFORMA_CANCELLED", 400);
  }
  if (proforma.status === "DRAFT") {
    throw new AccountingError("Issue the proforma before recording payment", "PROFORMA_NOT_ISSUED", 400);
  }

  const linkedTaxInvoice = pickPrimaryLinkedInvoice(proforma.invoices);
  if (linkedTaxInvoice) {
    throw new AccountingError(
      `Tax invoice ${linkedTaxInvoice.number} is linked to this proforma. Record payments on the tax invoice instead.`,
      "PROFORMA_ALREADY_CONVERTED",
      409,
      { invoiceId: linkedTaxInvoice.id, invoiceNumber: linkedTaxInvoice.number }
    );
  }

  const alreadyPaid = toNumber(proforma.amountPaid);
  const total = toNumber(proforma.total);
  if (isProformaFullyPaid(total, alreadyPaid)) {
    throw new AccountingError(
      `Proforma is already paid in full (₹${alreadyPaid.toFixed(2)} of ₹${total.toFixed(2)})`,
      "PROFORMA_PAID_IN_FULL",
      409
    );
  }

  const nextPaid = round2(alreadyPaid + amount);
  if (nextPaid - total > 0.01) {
    throw new AccountingError(
      `Payment would exceed proforma total (paid ${alreadyPaid}, total ${total})`,
      "PAYMENT_EXCEEDS_TOTAL",
      409
    );
  }

  const ctx = await getDefaultOrgContext();
  const period = await ensureOpenPeriod(prisma, {
    organisationId: ctx.organisationId,
    legalEntityId: ctx.legalEntityId,
    date: input.paymentDate ?? new Date(),
  });

  // Advance receipt against party before tax invoice exists
  const updated = await prisma.$transaction(
    async (tx) => {
    const { allocateNextNumber } = await import("@/lib/accounting/document-series");
    const { getAccountBySystemKey: getAcct, postBalancedJournal: postJv } = await import(
      "@/lib/accounting/journals"
    );
    const { number } = await allocateNextNumber(tx, {
      organisationId: ctx.organisationId,
      documentType: "PAYMENT_RECEIPT",
      fiscalYearId: period.fiscalYearId,
      fiscalYearLabel: period.fiscalYearLabel,
      prefix: "ADV",
      sourceType: "ProformaInvoice",
      sourceId: proforma.id,
    });
    const method = input.method ?? "BANK_TRANSFER";
    const cashOrBank = await getAcct(tx, ctx.legalEntityId, method === "CASH" ? "CASH" : "BANK");
    const ar = await getAcct(tx, ctx.legalEntityId, "ACCOUNTS_RECEIVABLE");

    const payment = await tx.payment.create({
      data: {
        organisationId: ctx.organisationId,
        partyId: proforma.partyId,
        accountId: cashOrBank.id,
        number,
        direction: "RECEIPT",
        method,
        status: "CLEARED",
        paymentDate: input.paymentDate ?? new Date(),
        amount,
        reference: input.reference || `Advance for ${proforma.number}`,
        clearedAt: new Date(),
        metadata: { proformaInvoiceId: proforma.id, kind: "PROFORMA_ADVANCE" },
      },
    });

    await postJv(tx, {
      organisationId: ctx.organisationId,
      legalEntityId: ctx.legalEntityId,
      entryDate: input.paymentDate ?? new Date(),
      sourceType: "ProformaAdvance",
      sourceId: payment.id,
      narration: `Advance against proforma ${proforma.number}`,
      idempotencyKey: `proforma-adv-${payment.id}`,
      lines: [
        { accountId: cashOrBank.id, debit: amount, description: `Advance ${number}` },
        {
          accountId: ar.id,
          partyId: proforma.partyId,
          credit: amount,
          description: `Customer advance ${proforma.number}`,
        },
      ],
    });

    return tx.proformaInvoice.update({
      where: { id: proforma.id },
      data: {
        amountPaid: nextPaid,
        paymentReceivedAt: new Date(),
        status: proforma.status === "DRAFT" ? "ISSUED" : proforma.status,
        issuedAt: proforma.issuedAt ?? new Date(),
        terms: {
          ...((proforma.terms as Record<string, unknown>) || {}),
          lastAdvancePaymentId: payment.id,
          lastAdvanceAmount: amount,
        },
      },
      include: { lines: true, party: true, invoices: true },
    });
    },
    { maxWait: 10_000, timeout: 20_000 }
  );

  await writeAuditEvent({
    organisationId: proforma.organisationId,
    actorUserId: input.userId,
    action: "PROFORMA_PAYMENT_RECORDED",
    entityType: "ProformaInvoice",
    entityId: proforma.id,
    after: { amountPaid: nextPaid, paymentAmount: amount },
  });

  return updated;
}

export async function convertProformaToTaxInvoice(
  proformaId: string,
  userId?: string,
  opts?: { warehouseId?: string; issue?: boolean }
): Promise<{
  invoice: Awaited<ReturnType<typeof issueTaxInvoice>>;
  created: boolean;
}> {
  const ctx = await getDefaultOrgContext();
  const proforma = await prisma.proformaInvoice.findUniqueOrThrow({
    where: { id: proformaId },
    include: {
      lines: true,
      party: true,
    },
  });

  const [priorInvoice, otherInvoice, period] = await Promise.all([
    findActiveTaxInvoiceForProforma(prisma, proformaId),
    proforma.quoteId
      ? findActiveTaxInvoiceForQuote(proforma.quoteId, proforma.id)
      : Promise.resolve(null),
    ensureOpenPeriod(prisma, {
      organisationId: ctx.organisationId,
      legalEntityId: ctx.legalEntityId,
      date: new Date(),
    }),
  ]);

  if (priorInvoice) {
    throw proformaAlreadyConvertedError(priorInvoice);
  }

  if (otherInvoice) {
    throw new AccountingError(
      `Quote already has active tax invoice ${otherInvoice.number} from another proforma. Cancel that invoice before converting.`,
      "QUOTE_ALREADY_HAS_INVOICE",
      409
    );
  }

  if (proforma.status === "CANCELLED" || proforma.status === "VOID") {
    throw new AccountingError("Cannot convert a cancelled proforma", "PROFORMA_CANCELLED", 400);
  }
  if (toNumber(proforma.amountPaid) <= 0) {
    throw new AccountingError(
      "Record payment against this proforma before creating the GST tax invoice. Dummy (proforma) invoice must be paid first.",
      "PAYMENT_REQUIRED",
      400
    );
  }

  const partyGstin = proforma.party.gstin?.trim();
  if (!partyGstin) {
    throw new AccountingError(
      "Client GSTIN is required before creating a tax invoice. Onboard the client GSTIN (fetch from portal) and try again.",
      "CLIENT_GSTIN_REQUIRED",
      400
    );
  }

  const proformaLines = await enrichAccountingLinesWithProductHsn(
    proforma.lines,
    (ids) =>
      prisma.product.findMany({
        where: { id: { in: ids } },
        select: { id: true, hsnCode: true },
      })
  );

  const { invoice: draftOrExisting, created } = await prisma.$transaction(
    async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ProformaInvoice" WHERE id = ${proforma.id} FOR UPDATE`;

    const convertedAlready = await findActiveTaxInvoiceForProforma(tx, proforma.id);
    if (convertedAlready) {
      throw proformaAlreadyConvertedError(convertedAlready);
    }

    if (proforma.quoteId) {
      const otherQuoteInvoice = await tx.invoice.findFirst({
        where: {
          status: { notIn: [...TERMINAL_DOC_STATUSES] },
          proformaInvoice: {
            quoteId: proforma.quoteId,
            id: { not: proforma.id },
          },
        },
        select: { id: true, number: true },
        orderBy: { createdAt: "asc" },
      });
      if (otherQuoteInvoice) {
        throw new AccountingError(
          `Quote already has active tax invoice ${otherQuoteInvoice.number} from another proforma. Cancel that invoice before converting.`,
          "QUOTE_ALREADY_HAS_INVOICE",
          409
        );
      }
    }

    const newInvoice = await buildInvoiceFromLines(tx, {
      ctx,
      partyId: proforma.partyId,
      placeOfSupplyCode: proforma.placeOfSupplyCode,
      withGst: true,
      discountAmount: 0,
      freightAmount: 0,
      proformaInvoiceId: proforma.id,
      quoteId: proforma.quoteId,
      userId,
      period,
      proformaAmountPaid: toNumber(proforma.amountPaid),
      lines: proformaLines.map((l) => ({
        productId: l.productId,
        description: l.description,
        hsnCode: l.hsnCode,
        uqc: l.uqc,
        qty: toNumber(l.quantity),
        unitPrice: toNumber(l.unitPrice),
        taxRate: toNumber(l.taxRate),
        inclusiveAmount: l.taxInclusive ? toNumber(l.lineTotal) : undefined,
      })),
    });

    if (proforma.status === "DRAFT") {
      await tx.proformaInvoice.update({
        where: { id: proforma.id },
        data: { status: "ISSUED", issuedAt: new Date() },
      });
    }

    return { invoice: newInvoice, created: true };
    },
    { maxWait: 10_000, timeout: 20_000 }
  );

  if (opts?.issue !== false && draftOrExisting.status === "DRAFT") {
    const invoice = await issueTaxInvoice(draftOrExisting.id, userId, {
      warehouseId: opts?.warehouseId,
    });
    return { invoice, created };
  }
  return { invoice: draftOrExisting, created };
}

export async function issueTaxInvoice(
  invoiceId: string,
  userId?: string,
  opts?: { warehouseId?: string; skipStock?: boolean }
) {
  const ctx = await getDefaultOrgContext();

  const existing = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { party: true },
  });
  if (!existing.party.gstin?.trim()) {
    throw new AccountingError(
      "Client GSTIN is required before issuing a tax invoice. Onboard the client GSTIN first.",
      "CLIENT_GSTIN_REQUIRED",
      400
    );
  }

  return prisma.$transaction(
    async (tx) => {
    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { lines: { include: { product: true } }, party: true },
    });
    if (invoice.status !== "DRAFT") throw new Error("Only draft invoices can be issued");

    if (invoice.proformaInvoiceId) {
      const siblings = await tx.invoice.findMany({
        where: { proformaInvoiceId: invoice.proformaInvoiceId },
        select: { id: true, number: true, status: true, createdAt: true },
      });
      const issuedSibling = findIssuedSiblingInvoice(siblings, invoice.id);
      if (issuedSibling) {
        throw new AccountingError(
          `Proforma already has an issued tax invoice (${issuedSibling.number}). Cancel this duplicate draft instead of issuing it.`,
          "PROFORMA_ALREADY_INVOICED",
          409,
          { invoiceId: issuedSibling.id, invoiceNumber: issuedSibling.number }
        );
      }
    }

    const warehouseId = opts?.warehouseId ?? ctx.warehouseId;
    let cogsTotal = 0;

    if (!opts?.skipStock) {
      for (const line of invoice.lines) {
        if (!line.productId || line.product?.productType === "SERVICE") continue;
        const movement = await recordStockMovement(tx, {
          gstRegistrationId: invoice.gstRegistrationId,
          warehouseId,
          productId: line.productId,
          invoiceId: invoice.id,
          type: "SALE",
          quantity: toNumber(line.quantity),
          sourceType: "Invoice",
          sourceId: invoice.id,
          idempotencyKey: `sale-${invoice.id}-${line.id}`,
        });
        cogsTotal = round2(cogsTotal + toNumber(movement.value));
      }
    }

    const ar = await getAccountBySystemKey(tx, ctx.legalEntityId, "ACCOUNTS_RECEIVABLE");
    const sales = await getAccountBySystemKey(tx, ctx.legalEntityId, "SALES");
    const outputGst = await getAccountBySystemKey(tx, ctx.legalEntityId, "OUTPUT_GST");
    const inventory = await getAccountBySystemKey(tx, ctx.legalEntityId, "INVENTORY");
    const cogs = await getAccountBySystemKey(tx, ctx.legalEntityId, "COGS");

    const taxable = round2(toNumber(invoice.total) - toNumber(invoice.taxAmount));
    const journalLines: Array<{
      accountId: string;
      partyId?: string | null;
      description?: string;
      debit?: number;
      credit?: number;
    }> = [
      {
        accountId: ar.id,
        partyId: invoice.partyId,
        description: `Invoice ${invoice.number}`,
        debit: toNumber(invoice.total),
      },
      {
        accountId: sales.id,
        description: `Sales ${invoice.number}`,
        credit: taxable,
      },
    ];
    if (toNumber(invoice.taxAmount) > 0) {
      journalLines.push({
        accountId: outputGst.id,
        description: `Output GST ${invoice.number}`,
        credit: toNumber(invoice.taxAmount),
      });
    }
    if (cogsTotal > 0) {
      journalLines.push(
        { accountId: cogs.id, description: `COGS ${invoice.number}`, debit: cogsTotal },
        { accountId: inventory.id, description: `Inventory out ${invoice.number}`, credit: cogsTotal }
      );
    }

    await postBalancedJournal(tx, {
      organisationId: ctx.organisationId,
      legalEntityId: ctx.legalEntityId,
      entryDate: invoice.issueDate,
      sourceType: "Invoice",
      sourceId: invoice.id,
      narration: `Tax invoice ${invoice.number}`,
      idempotencyKey: `invoice-post-${invoice.id}`,
      lines: journalLines,
    });

    let proformaAmountPaid = 0;
    if (invoice.proformaInvoiceId) {
      const pf = await tx.proformaInvoice.findUnique({
        where: { id: invoice.proformaInvoiceId },
      });
      if (pf) {
        proformaAmountPaid = toNumber(pf.amountPaid);
        await allocateProformaAdvancesToInvoice(tx, {
          invoiceId: invoice.id,
          proformaInvoiceId: pf.id,
          partyId: invoice.partyId,
        });
        if (pf.quoteId) {
          await tx.quote.update({
            where: { id: pf.quoteId },
            data: { status: "INVOICE_GENERATED" },
          });
        }
      }
    }

    const paymentState = invoiceBalanceAfterProformaCredit(
      toNumber(invoice.total),
      proformaAmountPaid,
      "ISSUED"
    );

    const updated = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: paymentState.status,
        issuedAt: new Date(),
        balanceDue: paymentState.balanceDue,
      },
      include: { lines: true, party: true },
    });

    await writeAuditEvent({
      organisationId: ctx.organisationId,
      actorUserId: userId,
      action: "INVOICE_ISSUED",
      entityType: "Invoice",
      entityId: invoice.id,
      after: { number: invoice.number, total: toNumber(invoice.total), cogsTotal },
      tx,
    });

    return updated;
    },
    { maxWait: 10_000, timeout: 30_000 }
  ).then((updated) => {
    invalidateQuoteListCaches();
    return updated;
  });
}

export async function cancelInvoice(invoiceId: string, userIdOrReason: string, reasonMaybe?: string) {
  // Support both (id, reason, userId) and API style (id, userId, reason)
  const userId = reasonMaybe != null ? userIdOrReason : undefined;
  const reason = reasonMaybe != null ? reasonMaybe : userIdOrReason;

  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  if (invoice.status === "CANCELLED" || invoice.status === "VOID") {
    throw new AccountingError("Invoice already cancelled", "INVOICE_CANCELLED", 409);
  }
  if (invoice.status === "PAID") {
    throw new AccountingError("Cannot cancel a paid invoice", "INVOICE_PAID", 409);
  }
  const total = toNumber(invoice.total);
  const balanceDue = toNumber(invoice.balanceDue);
  if (balanceDue <= 0.009 && total > 0.009) {
    throw new AccountingError("Cannot cancel a paid invoice", "INVOICE_PAID", 409);
  }
  if (balanceDue < total - 0.01) {
    throw new AccountingError(
      "Cannot cancel a partially paid invoice; issue a credit note instead",
      "INVOICE_PARTIALLY_PAID",
      409
    );
  }

  const updated = await prisma.invoice.update({
    where: { id: invoiceId },
    data: { status: "CANCELLED", cancelledAt: new Date(), balanceDue: 0 },
    include: { lines: true, party: true },
  });

  await writeAuditEvent({
    organisationId: invoice.organisationId,
    actorUserId: userId,
    action: "INVOICE_CANCELLED",
    entityType: "Invoice",
    entityId: invoiceId,
    metadata: { reason },
  });

  return updated;
}

function decimalFields<T extends Record<string, unknown>>(row: T, keys: string[]) {
  const out: Record<string, unknown> = { ...row };
  for (const key of keys) {
    if (key in out) out[key] = toNumber(out[key]);
  }
  return out;
}

export function serializeInvoice(invoice: {
  id: string;
  number: string;
  status: string;
  issueDate: Date;
  dueDate?: Date | null;
  placeOfSupplyCode: string;
  subtotal: unknown;
  taxAmount: unknown;
  roundOff?: unknown;
  total: unknown;
  balanceDue: unknown;
  billingSnapshot?: unknown;
  immutableSnapshot?: unknown;
  issuedAt?: Date | null;
  cancelledAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
  party?: unknown;
  proformaInvoice?: { amountPaid?: unknown } | null;
  paymentAllocations?: unknown;
  lines?: Array<Record<string, unknown>>;
}) {
  const ledger = resolveInvoiceLedgerDisplay(invoice, invoice.proformaInvoice);
  return {
    ...invoice,
    status: ledger.status,
    subtotal: toNumber(invoice.subtotal),
    taxAmount: toNumber(invoice.taxAmount),
    roundOff: toNumber(invoice.roundOff),
    total: toNumber(invoice.total),
    balanceDue: ledger.balanceDue,
    lines: (invoice.lines || []).map((l) =>
      decimalFields(l, [
        "quantity",
        "unitPrice",
        "discountAmount",
        "taxableValue",
        "taxRate",
        "cgstAmount",
        "sgstAmount",
        "igstAmount",
        "cessAmount",
        "lineTotal",
      ])
    ),
  };
}

export function serializeProforma(proforma: {
  id: string;
  number: string;
  status: string;
  issueDate: Date;
  placeOfSupplyCode: string;
  subtotal: unknown;
  taxAmount: unknown;
  total: unknown;
  amountPaid?: unknown;
  paymentReceivedAt?: Date | null;
  billingSnapshot?: unknown;
  issuedAt?: Date | null;
  cancelledAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
  party?: unknown;
  quote?: unknown;
  invoices?: unknown;
  lines?: Array<Record<string, unknown>>;
}) {
  const total = toNumber(proforma.total);
  const amountPaid = toNumber(proforma.amountPaid);
  const hasClientGstin = Boolean(
    proforma.party && typeof proforma.party === "object" && "gstin" in proforma.party
      ? String((proforma.party as { gstin?: string | null }).gstin || "").trim()
      : ""
  );
  return {
    ...proforma,
    subtotal: toNumber(proforma.subtotal),
    taxAmount: toNumber(proforma.taxAmount),
    total,
    amountPaid,
    balanceDue: round2(Math.max(0, total - amountPaid)),
    hasClientGstin,
    canConvertToTaxInvoice: amountPaid > 0 && hasClientGstin,
    lines: (proforma.lines || []).map((l) =>
      decimalFields(l, [
        "quantity",
        "unitPrice",
        "discountAmount",
        "taxableValue",
        "taxRate",
        "cgstAmount",
        "sgstAmount",
        "igstAmount",
        "cessAmount",
        "lineTotal",
      ])
    ),
  };
}
