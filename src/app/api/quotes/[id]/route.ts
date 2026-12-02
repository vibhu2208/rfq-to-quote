import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { decimalToNumber } from "@/lib/quotes";
import {
  mergeQuotePatchWithExisting,
  patchQuoteScalarsOnly,
  persistQuoteFullUpdate,
  quotePatchNeedsExistingFetch,
  quotePatchTouchesLinesOrMoney,
  quoteUpdateSchema,
} from "@/lib/quote-persist";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import {
  attachQuotePatchTiming,
  createQuotePatchTimer,
  logQuotePatch,
} from "@/lib/quote-patch-instrumentation";

const quoteSchema = quoteUpdateSchema;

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
      warrantyQty: Number(li.warrantyQty ?? 0) || 0,
      warrantyUnit: li.warrantyUnit || "years",
      warrantyService: li.warrantyService || "",
      taxRate: decimalToNumber(li.taxRate),
      lineTotal: decimalToNumber(li.lineTotal),
    })),
  };
}

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await params;
  const slim =
    req.nextUrl.searchParams.get("slim") === "1" ||
    req.nextUrl.searchParams.get("slim") === "true";
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lineItems: slim
        ? { orderBy: { sortOrder: "asc" } }
        : {
            include: { product: { select: { id: true, code: true, name: true } } },
            orderBy: { sortOrder: "asc" },
          },
    },
  });
  if (!quote) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(serializeQuote(quote));
}

export async function PUT(req: NextRequest, { params }: Params) {
  const [{ error }, { id }, body] = await Promise.all([
    requireSession(),
    params,
    req.json(),
  ]);
  if (error) return error;

  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  return persistQuoteFullUpdate(id, parsed.data);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const timer = createQuotePatchTimer();
  const [{ error }, { id }, body] = await Promise.all([
    requireSession(),
    params,
    req.json(),
  ]);
  timer.mark("auth");
  if (error) return error;

  const parsed = quoteUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  timer.mark("parse");

  const patch = parsed.data;
  let response: Response;
  if (!quotePatchTouchesLinesOrMoney(patch)) {
    timer.startDb();
    response = await patchQuoteScalarsOnly(id, patch);
    timer.addRt(patch.fieldBases != null && Object.keys(patch.fieldBases).length > 0 ? 2 : 1);
    timer.endDb();
    timer.mark("scalar");
  } else {
    timer.startDb();
    let body = patch;
    if (quotePatchNeedsExistingFetch(patch)) {
      timer.addRt(1);
      const merged = await mergeQuotePatchWithExisting(id, patch);
      if (!merged) {
        timer.endDb();
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      body = merged;
      timer.mark("merge");
    }
    response = await persistQuoteFullUpdate(id, body, {
      touchLineItems: patch.lineItems !== undefined,
      responsePatch: patch,
    });
    timer.addRt(1);
    timer.endDb();
    timer.mark("persist");
  }
  const timing = timer.finish();
  logQuotePatch(id, timing);
  return attachQuotePatchTiming(response, timing);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await params;
  await prisma.quote.delete({ where: { id } });
  invalidateQuoteListCaches();
  return NextResponse.json({ ok: true });
}
