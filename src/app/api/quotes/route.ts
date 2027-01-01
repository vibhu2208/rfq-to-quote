import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { quoteScopeWhere } from "@/lib/access/where";
import { getCompanyConfig } from "@/lib/company";
import {
  calculateQuoteTotals,
  stripAdjustmentAmountOverrides,
  type ManualOverrides,
} from "@/lib/tax";
import { decimalToNumber, nextQuoteNumber } from "@/lib/quotes";
import { parseQuoteDate } from "@/lib/quote-format";
import { revalidateDashboardStats } from "@/lib/dashboard/stats-cache";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import { persistQuoteLineVendorCosts } from "@/lib/quote-line-cost-persist";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import { MAX_QUOTE_MONEY } from "@/lib/accounting/money";
import {
  quoteLineCostPriceSchema,
  quoteLineQtySchema,
  quoteLineSellPriceSchema,
} from "@/lib/quote-line-zod";
import { quoteOtherTaxLabelError } from "@/lib/quote-other-tax-validation";

const moneyAmount = z.coerce.number().nonnegative().max(MAX_QUOTE_MONEY);

const lineSchema = z.object({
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
  taxInclusive: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().optional().default(0),
});

const quoteSchema = z.object({
  buyerName: z.string().optional().default(""),
  buyerCompany: z.string().optional().default(""),
  buyerEmail: z.string().optional().default(""),
  buyerPhone: z.string().optional().default(""),
  buyerState: z.string().optional().default(""),
  buyerAddress: z.string().optional().default(""),
  buyerGstin: z.string().optional().default(""),
  withGst: z.boolean().optional().default(true),
  showHsn: z.boolean().optional().default(true),
  showUnit: z.boolean().optional().default(true),
  gstMode: z.enum(["AUTO", "CGST_SGST", "IGST"]).optional().default("AUTO"),
  deliveryCharge: moneyAmount.optional().default(0),
  discountPercent: z.coerce.number().nonnegative().optional().default(0),
  discountAmount: moneyAmount.optional().default(0),
  otherTaxAmount: moneyAmount.optional().default(0),
  otherTaxLabel: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  introText: z.string().optional().default(""),
  termsText: z.string().optional().default(""),
  closingText: z.string().optional().default(""),
  quoteName: z.string().optional().default(""),
  quoteDate: z.string().optional(),
  status: z.enum(["DRAFT", "SENT"]).optional().default("DRAFT"),
  manualOverrides: z
    .record(z.string(), z.union([z.boolean(), z.number()]))
    .optional()
    .default({}),
  // Manual total overrides (when flagged)
  subtotal: moneyAmount.optional(),
  gstAmount: moneyAmount.optional(),
  grandTotal: moneyAmount.optional(),
  lineItems: z.array(lineSchema).default([]),
}).superRefine((data, ctx) => {
  const labelError = quoteOtherTaxLabelError(data.otherTaxAmount, data.otherTaxLabel);
  if (labelError) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: labelError,
      path: ["otherTaxLabel"],
    });
  }
});

function serializeQuote(quote: {
  id: string;
  quoteNumber: string;
  status: string;
  version: number;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin: string;
  withGst: boolean;
  gstMode: string;
  subtotal: unknown;
  gstAmount: unknown;
  cgstAmount: unknown;
  sgstAmount: unknown;
  igstAmount: unknown;
  otherTaxAmount: unknown;
  otherTaxLabel: string;
  deliveryCharge: unknown;
  discountAmount: unknown;
  discountPercent: unknown;
  grandTotal: unknown;
  manualOverrides: unknown;
  notes: string;
  validUntil: Date | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lineItems?: Array<{
    id: string;
    productId: string | null;
    description: string;
    aliasName: string;
    qty: unknown;
    unit: string;
    unitPrice: unknown;
    costPrice?: unknown;
    costVendorName?: string;
    discountPercent?: unknown;
    warrantyQty?: number;
    warrantyUnit?: string;
    warrantyService?: string;
    taxInclusive?: boolean;
    taxRate: unknown;
    lineTotal: unknown;
    sortOrder: number;
    product?: { id: string; code: string; name: string } | null;
  }>;
}) {
  return {
    ...quote,
    subtotal: decimalToNumber(quote.subtotal),
    gstAmount: decimalToNumber(quote.gstAmount),
    cgstAmount: decimalToNumber(quote.cgstAmount),
    sgstAmount: decimalToNumber(quote.sgstAmount),
    igstAmount: decimalToNumber(quote.igstAmount),
    otherTaxAmount: decimalToNumber(quote.otherTaxAmount),
    deliveryCharge: decimalToNumber(quote.deliveryCharge),
    discountAmount: decimalToNumber(quote.discountAmount),
    discountPercent: decimalToNumber(quote.discountPercent),
    grandTotal: decimalToNumber(quote.grandTotal),
    lineItems: (quote.lineItems || []).map((li) => ({
      ...li,
      aliasName: li.aliasName || "",
      qty: decimalToNumber(li.qty),
      unitPrice: decimalToNumber(li.unitPrice),
      costPrice: li.costPrice != null ? decimalToNumber(li.costPrice) : null,
      costVendorName: li.costVendorName || "",
      discountPercent: decimalToNumber(li.discountPercent ?? 0),
      taxInclusive: Boolean(li.taxInclusive),
      warrantyQty: Number(li.warrantyQty ?? 0) || 0,
      warrantyUnit: li.warrantyUnit || "years",
      warrantyService: li.warrantyService || "",
      taxRate: decimalToNumber(li.taxRate),
      lineTotal: decimalToNumber(li.lineTotal),
    })),
  };
}

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = new URL(req.url).searchParams.get("status");
  const quotes = await prisma.quote.findMany({
    where: {
      ...(status ? { status: status as "DRAFT" } : {}),
      ...quoteScopeWhere(scope),
    },
    include: {
      lineItems: {
        include: { product: { select: { id: true, code: true, name: true } } },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json(quotes.map(serializeQuote));
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  const company = getCompanyConfig();
  const overrides = stripAdjustmentAmountOverrides(
    (data.manualOverrides || {}) as ManualOverrides
  );
  const lineItems = filterPlaceholderQuoteLines(data.lineItems);

  const calc = calculateQuoteTotals({
    lines: lineItems.map((l) => ({
      qty: l.qty,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      discountPercent: l.discountPercent ?? 0,
      taxInclusive: l.taxInclusive,
    })),
    withGst: data.withGst,
    buyerState: data.buyerState,
    buyerGstin: data.buyerGstin,
    sellerState: company.sellerState,
    gstMode: data.gstMode,
    deliveryCharge: data.deliveryCharge,
    discountPercent: data.discountPercent,
    discountAmount: data.discountAmount,
    otherTaxAmount: data.otherTaxAmount,
    overrides,
    previous: {
      subtotal: overrides.subtotal ? data.subtotal : undefined,
      gstAmount: overrides.gstAmount ? data.gstAmount : undefined,
    },
  });

  const quoteNumber = await nextQuoteNumber();

  const quote = await prisma.quote.create({
    data: {
      quoteNumber,
      quoteName: data.quoteName.trim(),
      ownerUserId: scope.userId,
      source: "MANUAL_ENTRY",
      status: data.status,
      buyerName: data.buyerName,
      buyerCompany: data.buyerCompany,
      buyerEmail: data.buyerEmail,
      buyerPhone: data.buyerPhone,
      buyerState: data.buyerState,
      buyerAddress: data.buyerAddress,
      buyerGstin: data.buyerGstin.trim().toUpperCase(),
      withGst: data.withGst,
      showHsn: data.showHsn,
      gstMode: data.gstMode,
      subtotal: calc.subtotal,
      gstAmount: calc.gstAmount,
      cgstAmount: calc.cgstAmount,
      sgstAmount: calc.sgstAmount,
      igstAmount: calc.igstAmount,
      otherTaxAmount: calc.otherTaxAmount,
      otherTaxLabel: data.otherTaxLabel,
      deliveryCharge: calc.deliveryCharge,
      discountAmount: calc.discountAmount,
      discountPercent: data.discountPercent,
      grandTotal: calc.grandTotal,
      manualOverrides: overrides,
      notes: data.notes,
      introText: data.introText,
      termsText: data.termsText,
      closingText: data.closingText,
      issuedAt: parseQuoteDate(data.quoteDate),
      sentAt: data.status === "SENT" ? new Date() : null,
      lineItems: {
        create: lineItems.map((l, i) => ({
          productId: l.productId || null,
          description: l.description,
          aliasName: l.aliasName?.trim() || "",
          qty: l.qty,
          unit: l.unit,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent ?? 0,
          warrantyQty: l.warrantyQty ?? 0,
          warrantyUnit: l.warrantyUnit ?? "years",
          warrantyService: l.warrantyService ?? "",
          taxRate: l.taxRate,
          hsnCode: (l.hsnCode || "").replace(/\D/g, "").slice(0, 8),
          customItem: Boolean(l.customItem),
          taxInclusive: Boolean(l.taxInclusive),
          lineTotal: calc.lineTotals[i] ?? l.qty * l.unitPrice,
          sortOrder: l.sortOrder ?? i,
        })),
      },
    },
    select: { id: true, quoteNumber: true, status: true, version: true },
  });

  await persistQuoteLineVendorCosts(
    prisma,
    quote.id,
    lineItems.map((l, i) => ({
      sortOrder: l.sortOrder ?? i,
      costPrice: l.costPrice,
      costVendorName: l.costVendorName,
    }))
  );

  revalidateDashboardStats();
  invalidateQuoteListCaches();
  return NextResponse.json(quote, { status: 201 });
}
