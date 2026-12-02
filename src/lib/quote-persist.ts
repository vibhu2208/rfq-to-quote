import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revalidateDashboardStats } from "@/lib/dashboard/stats-cache";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import { getCompanyConfig } from "@/lib/company";
import {
  calculateQuoteTotals,
  stripAdjustmentAmountOverrides,
  type ManualOverrides,
} from "@/lib/tax";
import { parseQuoteDate } from "@/lib/quote-format";
import {
  QuoteLineValidationError,
  sanitizeQuoteLinesForCreate,
} from "@/lib/quote-line-sanitize";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import { scheduleQuotePatchRevalidation } from "@/lib/quote-patch-instrumentation";
import {
  quoteLineCostPriceSchema,
  quoteLineQtySchema,
  quoteLineSellPriceSchema,
} from "@/lib/quote-line-zod";
import { MAX_QUOTE_MONEY } from "@/lib/accounting/money";
import {
  detectCommercialFieldConflicts,
  detectQuoteFieldConflicts,
  mergeCommercialTermsSubfields,
  resolveCommercialFieldBasesForTermsPatch,
  type CommercialFieldBases,
} from "@/lib/quote-save-patch";
import { formatQuoteInstant } from "@/lib/quote-format";

const moneyAmount = z.coerce.number().nonnegative().max(MAX_QUOTE_MONEY);

export const quoteLineSchema = z.object({
  id: z.string().optional(),
  productId: z.string().nullable().optional(),
  description: z.string().default(""),
  aliasName: z.string().optional().default(""),
  qty: quoteLineQtySchema,
  unit: z.string().default("nos"),
  unitPrice: quoteLineSellPriceSchema,
  costPrice: quoteLineCostPriceSchema.nullable().optional(),
  costVendorName: z.string().optional().default(""),
  discountPercent: z.coerce.number().nonnegative().optional().default(0),
  warrantyQty: z.coerce.number().int().nonnegative().optional().default(0),
  warrantyUnit: z.enum(["years", "months", "days"]).optional().default("years"),
  warrantyService: z.enum(["", "onsite", "offsite", "both"]).optional().default(""),
  taxRate: z.coerce.number().nonnegative().default(18),
  hsnCode: z.string().optional().default(""),
  customItem: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().optional().default(0),
});

export const quoteUpdateSchema = z.object({
  buyerName: z.string().optional(),
  buyerCompany: z.string().optional(),
  buyerEmail: z.string().optional(),
  buyerPhone: z.string().optional(),
  buyerState: z.string().optional(),
  buyerAddress: z.string().optional(),
  buyerGstin: z.string().optional(),
  withGst: z.boolean().optional(),
  showHsn: z.boolean().optional(),
  showUnit: z.boolean().optional(),
  gstMode: z.enum(["AUTO", "CGST_SGST", "IGST"]).optional(),
  deliveryCharge: moneyAmount.optional(),
  discountPercent: z.coerce.number().nonnegative().optional(),
  discountAmount: moneyAmount.optional(),
  otherTaxAmount: moneyAmount.optional(),
  otherTaxLabel: z.string().optional(),
  notes: z.string().optional(),
  quoteNumber: z.string().optional(),
  quoteName: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (value === null) return "";
      return value.trim();
    }),
  introText: z.string().optional(),
  termsText: z.string().optional(),
  closingText: z.string().optional(),
  quoteDate: z.string().optional(),
  status: z.enum(["DRAFT", "SENT", "ACCEPTED", "REJECTED"]).optional(),
  manualOverrides: z
    .record(z.string(), z.union([z.boolean(), z.number()]))
    .optional(),
  expectedVersion: z.number().int().positive().optional(),
  /** ISO timestamp; must match Quote.updatedAt when provided (optimistic concurrency). */
  expectedUpdatedAt: z.string().min(1).optional(),
  /** Client-side monotonic save timestamp; ignored by the server (no persistence). */
  clientSavedAt: z.number().int().nonnegative().optional(),
  /** Last acked value per patched field — enables field-level conflict detection. */
  fieldBases: z.record(z.string(), z.unknown()).optional(),
  /** Per commercial sub-field bases when termsText changes (payment / validity / delivery). */
  commercialFieldBases: z
    .object({
      paymentTerms: z.string().optional(),
      validity: z.string().optional(),
      delivery: z.string().optional(),
    })
    .optional(),
  subtotal: moneyAmount.optional(),
  gstAmount: moneyAmount.optional(),
  grandTotal: moneyAmount.optional(),
  lineItems: z.array(quoteLineSchema).optional(),
});

export type QuoteUpdateBody = z.infer<typeof quoteUpdateSchema>;

const scalarPatchKeys = [
  "buyerName",
  "buyerCompany",
  "buyerEmail",
  "buyerPhone",
  "buyerState",
  "buyerAddress",
  "buyerGstin",
  "withGst",
  "showHsn",
  "showUnit",
  "gstMode",
  "notes",
  "quoteNumber",
  "quoteName",
  "introText",
  "termsText",
  "closingText",
  "quoteDate",
  "status",
] as const;

type QuoteScalarRow = {
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin: string;
  withGst: boolean;
  showHsn: boolean;
  showUnit: boolean;
  gstMode: string;
  notes: string;
  quoteNumber: string;
  quoteName: string;
  introText: string;
  termsText: string;
  closingText: string;
  issuedAt: Date | null;
  status: string;
};

function quoteScalarRowToPatchExisting(row: QuoteScalarRow & { updatedAt?: Date }) {
  return {
    buyerName: row.buyerName,
    buyerCompany: row.buyerCompany,
    buyerEmail: row.buyerEmail,
    buyerPhone: row.buyerPhone,
    buyerState: row.buyerState,
    buyerAddress: row.buyerAddress,
    buyerGstin: row.buyerGstin,
    withGst: row.withGst,
    showHsn: row.showHsn,
    showUnit: row.showUnit,
    gstMode: row.gstMode,
    notes: row.notes,
    quoteNumber: row.quoteNumber,
    quoteName: row.quoteName,
    introText: row.introText,
    termsText: row.termsText,
    closingText: row.closingText,
    quoteDate: row.issuedAt
      ? formatQuoteInstant(row.issuedAt, "yyyy-MM-dd")
      : "",
    status: row.status,
  };
}

function quoteScalarClientField(
  key: (typeof scalarPatchKeys)[number],
  row: QuoteScalarRow
): unknown {
  if (key === "quoteDate") {
    return row.issuedAt ? formatQuoteInstant(row.issuedAt, "yyyy-MM-dd") : "";
  }
  return row[key];
}

type QuoteLinePatch = NonNullable<QuoteUpdateBody["lineItems"]>[number];

/** Reuse persisted line row ids when the client PATCH omits them (autosave payloads). */
export function bindQuoteLineIdsFromExisting(
  patchLines: QuoteLinePatch[],
  existingLines: Array<{ id: string; sortOrder: number }>
): QuoteLinePatch[] {
  const idBySort = new Map(existingLines.map((l) => [l.sortOrder, l.id] as const));
  const idByIndex = existingLines.map((l) => l.id);
  return patchLines.map((line, i) => {
    const trimmed = line.id?.trim();
    if (trimmed) return line;
    const sortOrder = line.sortOrder ?? i;
    const id = idBySort.get(sortOrder) ?? idByIndex[i];
    return id ? { ...line, id } : line;
  });
}

export function quotePatchTouchesLinesOrMoney(data: QuoteUpdateBody): boolean {
  if (data.lineItems !== undefined) return true;
  return (
    data.deliveryCharge !== undefined ||
    data.discountPercent !== undefined ||
    data.discountAmount !== undefined ||
    data.otherTaxAmount !== undefined ||
    data.manualOverrides !== undefined ||
    data.withGst !== undefined ||
    data.gstMode !== undefined ||
    data.buyerState !== undefined ||
    data.subtotal !== undefined ||
    data.gstAmount !== undefined ||
    data.grandTotal !== undefined
  );
}

/** True when the PATCH must load the current quote row before persisting (merge path). */
export function quotePatchNeedsExistingFetch(patch: QuoteUpdateBody): boolean {
  if (patch.lineItems === undefined) {
    return true;
  }
  const hasClientTotals =
    patch.subtotal !== undefined &&
    patch.gstAmount !== undefined &&
    patch.grandTotal !== undefined;
  if (!hasClientTotals) {
    return true;
  }
  if (patch.manualOverrides !== undefined) {
    return true;
  }
  return false;
}

export async function patchQuoteScalarsOnly(id: string, data: QuoteUpdateBody) {
  const expectedVersion = data.expectedVersion ?? null;
  const expectedUpdatedAt = data.expectedUpdatedAt
    ? new Date(data.expectedUpdatedAt)
    : null;
  const fieldBases = data.fieldBases;
  let commercialFieldBases = data.commercialFieldBases as
    | CommercialFieldBases
    | undefined;
  const fallbackPayment = getCompanyConfig().paymentTerms;
  const scalarPatch: Record<string, unknown> = {};
  for (const key of scalarPatchKeys) {
    const value = data[key as keyof QuoteUpdateBody];
    if (value !== undefined) {
      scalarPatch[key] = value;
    }
  }

  const useFieldBases =
    fieldBases != null && Object.keys(fieldBases).length > 0;

  if (useFieldBases) {
    const existingRow = await prisma.quote.findUnique({
      where: { id },
      select: {
        buyerName: true,
        buyerCompany: true,
        buyerEmail: true,
        buyerPhone: true,
        buyerState: true,
        buyerAddress: true,
        buyerGstin: true,
        withGst: true,
        showHsn: true,
        showUnit: true,
        gstMode: true,
        notes: true,
        quoteNumber: true,
        quoteName: true,
        introText: true,
        termsText: true,
        closingText: true,
        issuedAt: true,
        status: true,
        version: true,
        updatedAt: true,
      },
    });
    if (!existingRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const existing: Record<string, unknown> =
      quoteScalarRowToPatchExisting(existingRow);

    const patchForConflict = { ...scalarPatch };
    const basesForConflict = fieldBases ? { ...fieldBases } : {};
    const termsSubConflicts: string[] = [];
    if (typeof scalarPatch.termsText === "string") {
      commercialFieldBases = resolveCommercialFieldBasesForTermsPatch(
        scalarPatch.termsText,
        {
          commercialFieldBases,
          ackTermsText:
            typeof fieldBases?.termsText === "string"
              ? fieldBases.termsText
              : String(existing.termsText ?? ""),
          fallbackPayment,
        }
      );
    }
    if (
      typeof scalarPatch.termsText === "string" &&
      commercialFieldBases &&
      Object.keys(commercialFieldBases).length > 0
    ) {
      const subConflicts = detectCommercialFieldConflicts(
        String(existing.termsText ?? ""),
        scalarPatch.termsText,
        commercialFieldBases,
        fallbackPayment
      );
      if (subConflicts.length > 0) {
        termsSubConflicts.push(
          ...subConflicts.map((k) => `commercial.${k}`)
        );
      } else {
        scalarPatch.termsText = mergeCommercialTermsSubfields(
          String(existing.termsText ?? ""),
          scalarPatch.termsText,
          commercialFieldBases,
          fallbackPayment
        );
      }
      delete patchForConflict.termsText;
      delete basesForConflict.termsText;
    }

    const conflicts = [
      ...termsSubConflicts,
      ...detectQuoteFieldConflicts(
        existing,
        patchForConflict,
        basesForConflict
      ),
    ];
    if (conflicts.length > 0) {
      return NextResponse.json(
        {
          error:
            "This quote was saved in another tab. Reload before saving so that version is not overwritten.",
          code: "conflict",
          fields: conflicts,
          updatedAt: existingRow.updatedAt.toISOString(),
        },
        { status: 409 }
      );
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of scalarPatchKeys) {
      const value = scalarPatch[key];
      if (value === undefined) continue;
      if (key === "buyerGstin" && typeof value === "string") {
        patch.buyerGstin = value.trim().toUpperCase();
      } else if (key === "quoteDate" && typeof value === "string") {
        patch.issuedAt = parseQuoteDate(value);
      } else if (key === "status") {
        patch.status = value;
      } else {
        patch[key] = value;
      }
    }

    if (data.status === "SENT" && !patch.sentAt) {
      const prior = await prisma.quote.findUnique({
        where: { id },
        select: { sentAt: true },
      });
      if (prior && !prior.sentAt) {
        patch.sentAt = new Date();
      }
    }

    await prisma.quote.update({
      where: { id },
      data: {
        ...patch,
        version: { increment: 1 },
      },
    });
  } else {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of scalarPatchKeys) {
      const value = scalarPatch[key];
      if (value === undefined) continue;
      if (key === "buyerGstin" && typeof value === "string") {
        patch.buyerGstin = value.trim().toUpperCase();
      } else if (key === "quoteDate" && typeof value === "string") {
        patch.issuedAt = parseQuoteDate(value);
      } else if (key === "status") {
        patch.status = value;
      } else {
        patch[key] = value;
      }
    }

    if (data.status === "SENT" && !patch.sentAt) {
      const prior = await prisma.quote.findUnique({
        where: { id },
        select: { sentAt: true },
      });
      if (prior && !prior.sentAt) {
        patch.sentAt = new Date();
      }
    }

    const updated = await prisma.quote.updateMany({
      where: {
        id,
        ...(expectedVersion != null ? { version: expectedVersion } : {}),
        ...(expectedUpdatedAt != null ? { updatedAt: expectedUpdatedAt } : {}),
      },
      data: {
        ...patch,
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      const existing = await prisma.quote.findUnique({
        where: { id },
        select: { version: true, updatedAt: true },
      });
      if (existing) {
        const versionMismatch =
          data.expectedVersion != null && existing.version !== data.expectedVersion;
        const updatedAtMismatch =
          expectedUpdatedAt != null &&
          existing.updatedAt.getTime() !== expectedUpdatedAt.getTime();
        if (versionMismatch || updatedAtMismatch) {
          return NextResponse.json(
            {
              error:
                "This quote was saved in another tab. Reload before saving so that version is not overwritten.",
              code: "conflict",
              updatedAt: existing.updatedAt.toISOString(),
            },
            { status: 409 }
          );
        }
      }
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const quote = await prisma.quote.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      quoteNumber: true,
      status: true,
      version: true,
      updatedAt: true,
      buyerName: true,
      buyerCompany: true,
      buyerEmail: true,
      buyerPhone: true,
      buyerState: true,
      buyerAddress: true,
      buyerGstin: true,
      withGst: true,
      showHsn: true,
      showUnit: true,
      gstMode: true,
      notes: true,
      quoteName: true,
      introText: true,
      termsText: true,
      closingText: true,
      issuedAt: true,
    },
  });

  const responseBody: Record<string, unknown> = {
    id: quote.id,
    quoteNumber: quote.quoteNumber,
    status: quote.status,
    version: quote.version,
    updatedAt: quote.updatedAt.toISOString(),
  };
  for (const key of scalarPatchKeys) {
    if (scalarPatch[key] !== undefined) {
      responseBody[key] = quoteScalarClientField(key, quote);
    }
  }

  if (data.status) {
    try {
      const full = await prisma.quote.findUnique({
        where: { id },
        select: { rfqId: true, status: true },
      });
      if (full?.rfqId) {
        const { syncLeadStageFromQuoteStatus } = await import("@/lib/leads/stage");
        await syncLeadStageFromQuoteStatus({
          rfqId: full.rfqId,
          quoteStatus: full.status,
        });
      }
    } catch {
      // CRM sync best-effort
    }
  }

  scheduleQuotePatchRevalidation(revalidateDashboardStats, invalidateQuoteListCaches);
  return NextResponse.json(responseBody);
}

export type PersistQuoteFullUpdateOptions = {
  /** When false, only quote scalar/money columns are written (no line table work). */
  touchLineItems?: boolean;
  /** Original PATCH body — used to shape a slim JSON response. */
  responsePatch?: QuoteUpdateBody;
};

function buildSlimQuotePatchJson(
  row: {
    id: string;
    quoteNumber: string;
    status: string;
    version: number;
    updatedAt: Date;
    subtotal?: unknown;
    gstAmount?: unknown;
    grandTotal?: unknown;
  },
  data: QuoteUpdateBody,
  responsePatch?: QuoteUpdateBody
) {
  const body: Record<string, unknown> = {
    id: row.id,
    quoteNumber: row.quoteNumber,
    status: row.status,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    subtotal: Number(row.subtotal ?? data.subtotal ?? 0),
    gstAmount: Number(row.gstAmount ?? data.gstAmount ?? 0),
    grandTotal: Number(row.grandTotal ?? data.grandTotal ?? 0),
  };
  const patch = responsePatch ?? data;
  for (const key of scalarPatchKeys) {
    if (patch[key as keyof QuoteUpdateBody] !== undefined) {
      body[key] =
        key === "quoteDate" && data.quoteDate !== undefined
          ? data.quoteDate
          : patch[key as keyof QuoteUpdateBody];
    }
  }
  if (patch.lineItems !== undefined) {
    body.lineItems = patch.lineItems;
  }
  return body;
}

export async function persistQuoteFullUpdate(
  id: string,
  data: QuoteUpdateBody,
  options?: PersistQuoteFullUpdateOptions
) {
  const touchLineItems = options?.touchLineItems !== false;
  const company = getCompanyConfig();
  let lineItems = filterPlaceholderQuoteLines(data.lineItems ?? []);
  const overrides = stripAdjustmentAmountOverrides(
    (data.manualOverrides ?? {}) as ManualOverrides
  );

  if (lineItems.length > 0) {
    try {
      const sanitized = sanitizeQuoteLinesForCreate(
        lineItems.map((l, i) => ({
          productId: l.productId ?? null,
          description: l.description || "",
          aliasName: l.aliasName || "",
          qty: l.qty,
          unit: l.unit || "nos",
          unitPrice: l.unitPrice,
          costPrice: l.costPrice,
          costVendorName: l.costVendorName,
          taxRate: l.taxRate,
          discountPercent: l.discountPercent ?? 0,
          lineTotal: 0,
          sortOrder: l.sortOrder ?? i,
        }))
      );
      lineItems = lineItems.map((l, i) => ({
        ...l,
        unitPrice: sanitized[i].unitPrice,
        qty: sanitized[i].qty,
        taxRate: sanitized[i].taxRate,
        discountPercent: sanitized[i].discountPercent ?? l.discountPercent,
      }));
    } catch (e) {
      if (e instanceof QuoteLineValidationError) {
        return NextResponse.json({ error: e.message }, { status: 400 });
      }
      throw e;
    }
  }
  const nextNumber = data.quoteNumber?.trim() || "";
  const issuedAt =
    data.quoteDate !== undefined ? parseQuoteDate(data.quoteDate) : undefined;
  const status = data.status ?? null;

  const useClientMoneyTotals =
    data.lineItems !== undefined &&
    data.subtotal !== undefined &&
    data.gstAmount !== undefined &&
    data.grandTotal !== undefined &&
  !quotePatchNeedsExistingFetch(data);

  const calc = useClientMoneyTotals
    ? {
        subtotal: data.subtotal!,
        gstAmount: data.gstAmount!,
        grandTotal: data.grandTotal!,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        deliveryCharge: data.deliveryCharge ?? 0,
        discountAmount: data.discountAmount ?? 0,
        otherTaxAmount: data.otherTaxAmount ?? 0,
        lineTotals: lineItems.map(
          (l) => Math.round(Number(l.qty) * Number(l.unitPrice) * 100) / 100
        ),
      }
    : calculateQuoteTotals({
        lines: lineItems.map((l) => ({
          qty: l.qty,
          unitPrice: l.unitPrice,
          taxRate: l.taxRate,
          discountPercent: l.discountPercent ?? 0,
        })),
        withGst: data.withGst ?? true,
        buyerState: data.buyerState ?? "",
        sellerState: company.sellerState,
        gstMode: data.gstMode ?? "AUTO",
        deliveryCharge: data.deliveryCharge ?? 0,
        discountPercent: data.discountPercent ?? 0,
        discountAmount: data.discountAmount ?? 0,
        otherTaxAmount: data.otherTaxAmount ?? 0,
        overrides,
        previous: {
          subtotal: overrides.subtotal ? data.subtotal : undefined,
          gstAmount: overrides.gstAmount ? data.gstAmount : undefined,
        },
      });

  const linesJson = JSON.stringify(
    lineItems.map((l, i) => ({
      id: l.id || randomUUID(),
      productId: l.productId || null,
      description: l.description || "",
      aliasName: l.aliasName?.trim() || "",
      qty: l.qty,
      unit: l.unit || "pcs",
      unitPrice: l.unitPrice,
      costPrice: l.costPrice && l.costPrice > 0 ? l.costPrice : null,
      costVendorName: l.costVendorName?.trim() || "",
      discountPercent: l.discountPercent ?? 0,
      warrantyQty: l.warrantyQty ?? 0,
      warrantyUnit: l.warrantyUnit ?? "years",
      warrantyService: l.warrantyService ?? "",
      taxRate: l.taxRate,
      hsnCode: (l.hsnCode || "").replace(/\D/g, "").slice(0, 8),
      customItem: Boolean(l.customItem),
      lineTotal: calc.lineTotals[i] ?? l.qty * l.unitPrice,
      sortOrder: l.sortOrder ?? i,
    }))
  );

  try {
    const expectedVersion = data.expectedVersion ?? null;
    const expectedUpdatedAt = data.expectedUpdatedAt
      ? new Date(data.expectedUpdatedAt)
      : null;
    const scaleGstFromSnap = useClientMoneyTotals;
    type QuotePatchRow = {
      id: string;
      quoteNumber: string;
      status: string;
      version: number;
      updatedAt: Date;
      subtotal: unknown;
      gstAmount: unknown;
      grandTotal: unknown;
    };

  const rows = touchLineItems
    ? await prisma.$queryRaw<QuotePatchRow[]>`
        WITH snap AS (
          SELECT
            id,
            version,
            "updatedAt",
            "gstAmount",
            "cgstAmount",
            "sgstAmount",
            "igstAmount"
          FROM "Quote"
          WHERE id = ${id}
        ),
        upd AS (
          UPDATE "Quote" q
          SET
            "buyerName" = COALESCE(${data.buyerName}, q."buyerName"),
            "buyerCompany" = COALESCE(${data.buyerCompany}, q."buyerCompany"),
            "buyerEmail" = COALESCE(${data.buyerEmail}, q."buyerEmail"),
            "buyerPhone" = COALESCE(${data.buyerPhone}, q."buyerPhone"),
            "buyerState" = COALESCE(${data.buyerState}, q."buyerState"),
            "buyerAddress" = COALESCE(${data.buyerAddress}, q."buyerAddress"),
            "buyerGstin" = COALESCE(${data.buyerGstin?.trim().toUpperCase() ?? null}, q."buyerGstin"),
            "withGst" = COALESCE(${data.withGst}, q."withGst"),
            "showHsn" = COALESCE(${data.showHsn}, q."showHsn"),
            "showUnit" = COALESCE(${data.showUnit}, q."showUnit"),
            "gstMode" = COALESCE(${data.gstMode}, q."gstMode"),
            "subtotal" = ${calc.subtotal},
            "gstAmount" = ${calc.gstAmount},
            "cgstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."cgstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.cgstAmount}::numeric
            END,
            "sgstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."sgstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.sgstAmount}::numeric
            END,
            "igstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."igstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.igstAmount}::numeric
            END,
            "otherTaxAmount" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.otherTaxAmount}, q."otherTaxAmount")
              ELSE ${calc.otherTaxAmount}::numeric
            END,
            "otherTaxLabel" = COALESCE(${data.otherTaxLabel}, q."otherTaxLabel"),
            "deliveryCharge" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.deliveryCharge}, q."deliveryCharge")
              ELSE ${calc.deliveryCharge}::numeric
            END,
            "discountAmount" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.discountAmount}, q."discountAmount")
              ELSE ${calc.discountAmount}::numeric
            END,
            "discountPercent" = COALESCE(${data.discountPercent}, q."discountPercent"),
            "grandTotal" = ${calc.grandTotal},
            "manualOverrides" = CASE
              WHEN ${scaleGstFromSnap} THEN q."manualOverrides"
              ELSE COALESCE(${JSON.stringify(overrides)}::jsonb, q."manualOverrides")
            END,
            "notes" = COALESCE(${data.notes}, q."notes"),
            "quoteNumber" = COALESCE(NULLIF(${nextNumber}, ''), q."quoteNumber"),
            "quoteName" = COALESCE(${data.quoteName}, q."quoteName"),
            "introText" = COALESCE(${data.introText}, q."introText"),
            "termsText" = COALESCE(${data.termsText}, q."termsText"),
            "closingText" = COALESCE(${data.closingText}, q."closingText"),
            "issuedAt" = COALESCE(${issuedAt}, q."issuedAt"),
            "status" = CASE
              WHEN ${status}::text IS NULL THEN q."status"
              ELSE CAST(${status} AS "QuoteStatus")
            END,
            "sentAt" = CASE
              WHEN ${status}::text = 'SENT' AND q."sentAt" IS NULL THEN NOW()
              ELSE q."sentAt"
            END,
            "version" = q."version" + 1,
            "updatedAt" = NOW()
          FROM snap
          WHERE q.id = snap.id
            AND (${expectedVersion}::int IS NULL OR snap.version = ${expectedVersion}::int)
            AND (
              ${expectedUpdatedAt}::timestamptz IS NULL
              OR snap."updatedAt" = ${expectedUpdatedAt}::timestamptz
            )
          RETURNING q.id, q."quoteNumber", q.status::text AS status, q.version, q."updatedAt",
            q."subtotal", q."gstAmount", q."grandTotal"
        ),
        del AS (
          DELETE FROM "QuoteLineItem" li
          WHERE li."quoteId" IN (SELECT id FROM upd)
            AND jsonb_array_length(${linesJson}::jsonb) > 0
            AND NOT EXISTS (
              SELECT 1
              FROM jsonb_array_elements(${linesJson}::jsonb) AS e
              WHERE (
                NULLIF(btrim(e->>'id'), '') IS NOT NULL
                AND NULLIF(btrim(e->>'id'), '') = li.id
              )
              OR COALESCE((e->>'sortOrder')::int, -1) = li."sortOrder"
            )
          RETURNING id
        ),
        ins AS (
          INSERT INTO "QuoteLineItem" (
            "id", "quoteId", "productId", "description", "aliasName",
            "qty", "unit", "unitPrice", "costPrice", "costVendorName",
            "discountPercent", "warrantyQty", "warrantyUnit", "warrantyService",
            "taxRate", "hsnCode", "customItem", "lineTotal", "sortOrder"
          )
          SELECT
            COALESCE(
              NULLIF(btrim(e->>'id'), ''),
              (
                SELECT li.id
                FROM "QuoteLineItem" li
                WHERE li."quoteId" = ${id}
                  AND li."sortOrder" = COALESCE((e->>'sortOrder')::int, 0)
                LIMIT 1
              ),
              replace(gen_random_uuid()::text, '-', '')
            ),
            (SELECT id FROM upd),
            NULLIF(e->>'productId', ''),
            COALESCE(e->>'description', ''),
            COALESCE(e->>'aliasName', ''),
            COALESCE((e->>'qty')::numeric, 0),
            COALESCE(e->>'unit', 'nos'),
            COALESCE((e->>'unitPrice')::numeric, 0),
            NULLIF(e->>'costPrice', '')::numeric,
            COALESCE(e->>'costVendorName', ''),
            COALESCE((e->>'discountPercent')::numeric, 0),
            COALESCE((e->>'warrantyQty')::int, 0),
            COALESCE(e->>'warrantyUnit', 'years'),
            COALESCE(e->>'warrantyService', ''),
            COALESCE((e->>'taxRate')::numeric, 18),
            COALESCE(e->>'hsnCode', ''),
            COALESCE((e->>'customItem')::boolean, false),
            COALESCE((e->>'lineTotal')::numeric, 0),
            COALESCE((e->>'sortOrder')::int, 0)
          FROM jsonb_array_elements(${linesJson}::jsonb) AS e
          WHERE EXISTS (SELECT 1 FROM upd)
            AND jsonb_array_length(${linesJson}::jsonb) > 0
          ON CONFLICT ("id") DO UPDATE SET
            "quoteId" = EXCLUDED."quoteId",
            "productId" = EXCLUDED."productId",
            "description" = EXCLUDED."description",
            "aliasName" = EXCLUDED."aliasName",
            "qty" = EXCLUDED."qty",
            "unit" = EXCLUDED."unit",
            "unitPrice" = EXCLUDED."unitPrice",
            "costPrice" = EXCLUDED."costPrice",
            "costVendorName" = EXCLUDED."costVendorName",
            "discountPercent" = EXCLUDED."discountPercent",
            "warrantyQty" = EXCLUDED."warrantyQty",
            "warrantyUnit" = EXCLUDED."warrantyUnit",
            "warrantyService" = EXCLUDED."warrantyService",
            "taxRate" = EXCLUDED."taxRate",
            "hsnCode" = EXCLUDED."hsnCode",
            "customItem" = EXCLUDED."customItem",
            "lineTotal" = EXCLUDED."lineTotal",
            "sortOrder" = EXCLUDED."sortOrder"
        )
        SELECT id, "quoteNumber", status, version, "updatedAt", "subtotal", "gstAmount", "grandTotal" FROM upd
      `
    : await prisma.$queryRaw<QuotePatchRow[]>`
        WITH snap AS (
          SELECT
            id,
            version,
            "updatedAt",
            "gstAmount",
            "cgstAmount",
            "sgstAmount",
            "igstAmount"
          FROM "Quote"
          WHERE id = ${id}
        ),
        upd AS (
          UPDATE "Quote" q
          SET
            "buyerName" = COALESCE(${data.buyerName}, q."buyerName"),
            "buyerCompany" = COALESCE(${data.buyerCompany}, q."buyerCompany"),
            "buyerEmail" = COALESCE(${data.buyerEmail}, q."buyerEmail"),
            "buyerPhone" = COALESCE(${data.buyerPhone}, q."buyerPhone"),
            "buyerState" = COALESCE(${data.buyerState}, q."buyerState"),
            "buyerAddress" = COALESCE(${data.buyerAddress}, q."buyerAddress"),
            "buyerGstin" = COALESCE(${data.buyerGstin?.trim().toUpperCase() ?? null}, q."buyerGstin"),
            "withGst" = COALESCE(${data.withGst}, q."withGst"),
            "showHsn" = COALESCE(${data.showHsn}, q."showHsn"),
            "showUnit" = COALESCE(${data.showUnit}, q."showUnit"),
            "gstMode" = COALESCE(${data.gstMode}, q."gstMode"),
            "subtotal" = ${calc.subtotal},
            "gstAmount" = ${calc.gstAmount},
            "cgstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."cgstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.cgstAmount}::numeric
            END,
            "sgstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."sgstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.sgstAmount}::numeric
            END,
            "igstAmount" = CASE
              WHEN ${scaleGstFromSnap} AND snap."gstAmount"::numeric > 0 THEN
                ROUND(
                  (snap."igstAmount"::numeric / snap."gstAmount"::numeric) * ${calc.gstAmount}::numeric,
                  2
                )
              ELSE ${calc.igstAmount}::numeric
            END,
            "otherTaxAmount" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.otherTaxAmount}, q."otherTaxAmount")
              ELSE ${calc.otherTaxAmount}::numeric
            END,
            "otherTaxLabel" = COALESCE(${data.otherTaxLabel}, q."otherTaxLabel"),
            "deliveryCharge" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.deliveryCharge}, q."deliveryCharge")
              ELSE ${calc.deliveryCharge}::numeric
            END,
            "discountAmount" = CASE
              WHEN ${scaleGstFromSnap} THEN COALESCE(${data.discountAmount}, q."discountAmount")
              ELSE ${calc.discountAmount}::numeric
            END,
            "discountPercent" = COALESCE(${data.discountPercent}, q."discountPercent"),
            "grandTotal" = ${calc.grandTotal},
            "manualOverrides" = CASE
              WHEN ${scaleGstFromSnap} THEN q."manualOverrides"
              ELSE COALESCE(${JSON.stringify(overrides)}::jsonb, q."manualOverrides")
            END,
            "notes" = COALESCE(${data.notes}, q."notes"),
            "quoteNumber" = COALESCE(NULLIF(${nextNumber}, ''), q."quoteNumber"),
            "quoteName" = COALESCE(${data.quoteName}, q."quoteName"),
            "introText" = COALESCE(${data.introText}, q."introText"),
            "termsText" = COALESCE(${data.termsText}, q."termsText"),
            "closingText" = COALESCE(${data.closingText}, q."closingText"),
            "issuedAt" = COALESCE(${issuedAt}, q."issuedAt"),
            "status" = CASE
              WHEN ${status}::text IS NULL THEN q."status"
              ELSE CAST(${status} AS "QuoteStatus")
            END,
            "sentAt" = CASE
              WHEN ${status}::text = 'SENT' AND q."sentAt" IS NULL THEN NOW()
              ELSE q."sentAt"
            END,
            "version" = q."version" + 1,
            "updatedAt" = NOW()
          FROM snap
          WHERE q.id = snap.id
            AND (${expectedVersion}::int IS NULL OR snap.version = ${expectedVersion}::int)
            AND (
              ${expectedUpdatedAt}::timestamptz IS NULL
              OR snap."updatedAt" = ${expectedUpdatedAt}::timestamptz
            )
          RETURNING q.id, q."quoteNumber", q.status::text AS status, q.version, q."updatedAt",
            q."subtotal", q."gstAmount", q."grandTotal"
        )
        SELECT id, "quoteNumber", status, version, "updatedAt", "subtotal", "gstAmount", "grandTotal" FROM upd
      `;

    const quote = rows[0];
    if (!quote) {
      const existing = await prisma.quote.findUnique({
        where: { id },
        select: { version: true },
      });
      if (
        existing &&
        data.expectedVersion != null &&
        existing.version !== data.expectedVersion
      ) {
        return NextResponse.json(
          {
            error:
              "This quote was saved in another tab. Reload before saving so that version is not overwritten.",
            code: "conflict",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (status) {
      try {
        const full = await prisma.quote.findUnique({
          where: { id },
          select: { rfqId: true, status: true },
        });
        if (full?.rfqId) {
          const { syncLeadStageFromQuoteStatus } = await import("@/lib/leads/stage");
          await syncLeadStageFromQuoteStatus({
            rfqId: full.rfqId,
            quoteStatus: full.status,
          });
        }
      } catch {
        // CRM sync best-effort
      }
    }

    scheduleQuotePatchRevalidation(revalidateDashboardStats, invalidateQuoteListCaches);
    return NextResponse.json(
      buildSlimQuotePatchJson(quote, data, options?.responsePatch)
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message.includes("Quote_quoteNumber_key") || message.includes("quoteNumber")) {
      return NextResponse.json(
        { error: "That ref no is already used by another quote" },
        { status: 400 }
      );
    }
    if (/numeric|decimal|overflow|out of range|value too long/i.test(message)) {
      return NextResponse.json(
        { error: "One or more amounts are too large to save" },
        { status: 400 }
      );
    }
    if (
      message.includes("23505") ||
      message.includes("already exists") ||
      (e instanceof Error &&
        "code" in e &&
        (e as { code?: string }).code === "P2010")
    ) {
      const existing = await prisma.quote.findUnique({
        where: { id },
        select: {
          id: true,
          quoteNumber: true,
          status: true,
          version: true,
        },
      });
      if (existing) {
        return NextResponse.json({
          id: existing.id,
          quoteNumber: existing.quoteNumber,
          status: existing.status,
          version: existing.version,
        });
      }
    }
    throw e;
  }
}

export async function mergeQuotePatchWithExisting(
  id: string,
  patch: QuoteUpdateBody
): Promise<QuoteUpdateBody | null> {
  const existing = await prisma.quote.findUnique({
    where: { id },
    include: {
      lineItems: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!existing) return null;

  const fallbackPayment = getCompanyConfig().paymentTerms;
  let mergedTermsText = patch.termsText;
  if (typeof patch.termsText === "string") {
    const commercialFieldBases = resolveCommercialFieldBasesForTermsPatch(
      patch.termsText,
      {
        commercialFieldBases: patch.commercialFieldBases as
          | CommercialFieldBases
          | undefined,
        ackTermsText:
          typeof patch.fieldBases?.termsText === "string"
            ? (patch.fieldBases.termsText as string)
            : existing.termsText,
        fallbackPayment,
      }
    );
    if (commercialFieldBases && Object.keys(commercialFieldBases).length > 0) {
      const conflicts = detectCommercialFieldConflicts(
        existing.termsText,
        patch.termsText,
        commercialFieldBases,
        fallbackPayment
      );
      if (conflicts.length === 0) {
        mergedTermsText = mergeCommercialTermsSubfields(
          existing.termsText,
          patch.termsText,
          commercialFieldBases,
          fallbackPayment
        );
      }
    }
  }

  const merged: QuoteUpdateBody = {
    buyerName: patch.buyerName ?? existing.buyerName,
    buyerCompany: patch.buyerCompany ?? existing.buyerCompany,
    buyerEmail: patch.buyerEmail ?? existing.buyerEmail,
    buyerPhone: patch.buyerPhone ?? existing.buyerPhone,
    buyerState: patch.buyerState ?? existing.buyerState,
    buyerAddress: patch.buyerAddress ?? existing.buyerAddress,
    buyerGstin: patch.buyerGstin ?? existing.buyerGstin,
    withGst: patch.withGst ?? existing.withGst,
    showHsn: patch.showHsn ?? existing.showHsn,
    showUnit: patch.showUnit ?? (existing as { showUnit?: boolean }).showUnit ?? true,
    gstMode: (patch.gstMode ?? existing.gstMode) as QuoteUpdateBody["gstMode"],
    deliveryCharge:
      patch.deliveryCharge ?? Number(existing.deliveryCharge ?? 0),
    discountPercent:
      patch.discountPercent ?? Number(existing.discountPercent ?? 0),
    discountAmount:
      patch.discountAmount ?? Number(existing.discountAmount ?? 0),
    otherTaxAmount:
      patch.otherTaxAmount ?? Number(existing.otherTaxAmount ?? 0),
    otherTaxLabel: patch.otherTaxLabel ?? existing.otherTaxLabel,
    notes: patch.notes ?? existing.notes,
    quoteNumber: patch.quoteNumber ?? existing.quoteNumber,
    quoteName:
      patch.quoteName !== undefined
        ? patch.quoteName
        : existing.quoteName ?? "",
    introText: patch.introText ?? existing.introText ?? "",
    termsText: mergedTermsText ?? existing.termsText ?? "",
    closingText: patch.closingText ?? existing.closingText ?? "",
    quoteDate: patch.quoteDate,
    status: patch.status,
    manualOverrides:
      patch.manualOverrides ??
      (existing.manualOverrides as QuoteUpdateBody["manualOverrides"]),
    expectedVersion: patch.expectedVersion,
    subtotal: patch.subtotal ?? Number(existing.subtotal ?? 0),
    gstAmount: patch.gstAmount ?? Number(existing.gstAmount ?? 0),
    grandTotal: patch.grandTotal ?? Number(existing.grandTotal ?? 0),
    lineItems:
      patch.lineItems != null
        ? bindQuoteLineIdsFromExisting(patch.lineItems, existing.lineItems)
        : existing.lineItems.map((li) => ({
        id: li.id,
        productId: li.productId,
        description: li.description,
        aliasName: li.aliasName,
        qty: Number(li.qty),
        unit: li.unit,
        unitPrice: Number(li.unitPrice),
        costPrice: li.costPrice != null ? Number(li.costPrice) : null,
        costVendorName: li.costVendorName ?? "",
        discountPercent: Number(li.discountPercent ?? 0),
        warrantyQty: li.warrantyQty ?? 0,
        warrantyUnit: (li.warrantyUnit ?? "years") as "years" | "months" | "days",
        warrantyService: (li.warrantyService ?? "") as
          | ""
          | "onsite"
          | "offsite"
          | "both",
        taxRate: Number(li.taxRate),
        hsnCode: "",
        customItem: li.customItem,
        sortOrder: li.sortOrder,
      })),
  };
  return merged;
}