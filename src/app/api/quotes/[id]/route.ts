import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findQuoteForScope, notFoundJson } from "@/lib/access/guards";
import { quoteScopeWhere } from "@/lib/access/where";
import { decimalToNumber } from "@/lib/quotes";
import {
  quoteUpdateBodyNeedsLegacyTextLookup,
  stripUnchangedLegacyQuoteTextFields,
} from "@/lib/quote-commercial";
import {
  mergeQuotePatchWithExisting,
  patchQuoteScalarsOnly,
  persistQuoteFullUpdate,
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

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const slim =
    req.nextUrl.searchParams.get("slim") === "1" ||
    req.nextUrl.searchParams.get("slim") === "true";
  const quote = await prisma.quote.findFirst({
    where: { id, ...quoteScopeWhere(scope) },
    include: {
      lineItems: slim
        ? { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }
        : {
            include: {
              product: {
                select: { id: true, code: true, name: true, description: true },
              },
            },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
    },
  });
  if (!quote) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(serializeQuote(quote));
}

async function parseQuoteUpdateBody(
  id: string,
  body: Record<string, unknown>
) {
  const existing = quoteUpdateBodyNeedsLegacyTextLookup(body)
    ? await prisma.quote.findUnique({
        where: { id },
        select: { quoteName: true, buyerCompany: true, buyerAddress: true },
      })
    : null;
  const forParse = stripUnchangedLegacyQuoteTextFields(body, existing);
  return quoteSchema.safeParse(forParse);
}

export async function PUT(req: NextRequest, { params }: Params) {
  const [{ session, error }, { id }, body] = await Promise.all([
    requireSession(),
    params,
    req.json(),
  ]);
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await findQuoteForScope(id, scope))) return notFoundJson();

  const parsed = await parseQuoteUpdateBody(
    id,
    body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  );
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  return persistQuoteFullUpdate(id, parsed.data);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const timer = createQuotePatchTimer();
  const [{ session, error }, { id }, body] = await Promise.all([
    requireSession(),
    params,
    req.json(),
  ]);
  timer.mark("auth");
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await findQuoteForScope(id, scope))) return notFoundJson();

  const parsed = await parseQuoteUpdateBody(
    id,
    body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  );
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  timer.mark("parse");

  const patch = parsed.data;
  let response: Response;
  if (!quotePatchTouchesLinesOrMoney(patch)) {
    timer.startDb();
    response = await patchQuoteScalarsOnly(id, patch);
    timer.endDb();
    timer.mark("scalar");
  } else {
    timer.startDb();
    const merged = await mergeQuotePatchWithExisting(id, patch);
    timer.endDb();
    timer.mark("merge");
    if (!merged) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    timer.startDb();
    response = await persistQuoteFullUpdate(id, merged, {
      touchLineItems: patch.lineItems !== undefined,
      responsePatch: patch,
    });
    timer.endDb();
    timer.mark("persist");
  }
  const timing = timer.finish();
  logQuotePatch(id, timing);
  return attachQuotePatchTiming(response, timing);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await findQuoteForScope(id, scope))) return notFoundJson();
  await prisma.quote.delete({ where: { id } });
  invalidateQuoteListCaches();
  return NextResponse.json({ ok: true });
}
