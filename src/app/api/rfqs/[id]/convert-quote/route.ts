import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import {
  createQuoteFromRfq,
  logQuoteGeneratedActivity,
  markRfqQuoted,
  previewSyncDraftQuoteFromRfq,
  QuoteLineValidationError,
  runDeferredConvertSnapshotPersist,
} from "@/lib/quote-from-rfq";
import { dedupeConvertLinesByRfqLineId } from "@/lib/convert-quote-lines";
import { persistRfqProductSelections } from "@/lib/rfq-product-selections-persist";
import type { ProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";
import { withServerTiming } from "@/lib/server-timing";
import { ensureActiveCatalogWarm } from "@/lib/active-catalog";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import { Prisma } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  productIds: z.array(z.string()).optional(),
  quantities: z.record(z.string(), z.coerce.number()).optional(),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1).optional().nullable(),
        rfqLineId: z.coerce.number().int().positive().optional(),
        qty: z.coerce.number().optional(),
        unitPrice: z.coerce.number().optional(),
        costPrice: z.coerce.number().optional(),
        costVendorName: z.string().optional(),
        aliasName: z.string().optional(),
        unit: z.string().optional(),
        customLine: z.boolean().optional(),
      })
    )
    .optional(),
  syncDraft: z.boolean().optional(),
  preview: z.boolean().optional(),
  productSelections: z.unknown().optional(),
});

/**
 * Creates a draft quote from RFQ.
 * If productIds provided, uses matched catalog products (offer prices).
 * Otherwise falls back to a single text line from parsed specs.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const requestT0 = performance.now();
  const authT0 = performance.now();
  const { session, error } = await requireSession();
  const authMs = performance.now() - authT0;
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();

  let productIds: string[] = [];
  let quantities: Record<string, number> = {};
  let lines: Array<{
    productId: string | null;
    rfqLineId?: number;
    qty: number;
    unitPrice?: number;
    costPrice?: number;
    costVendorName?: string;
    aliasName?: string;
    unit?: string;
    customLine?: boolean;
  }> = [];
  let syncDraft = false;
  let preview = false;
  let productSelections: ProductSelectionsPayload | undefined;
  try {
    const json = await req.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(json);
    if (parsed.success) {
      productIds = parsed.data.productIds || [];
      quantities = parsed.data.quantities || {};
      syncDraft = Boolean(parsed.data.syncDraft);
      preview = Boolean(parsed.data.preview);
      if (parsed.data.productSelections) {
        productSelections =
          parsed.data.productSelections as unknown as ProductSelectionsPayload;
      }
      lines = dedupeConvertLinesByRfqLineId(
        (parsed.data.lines || []).map((line) => ({
          productId: line.productId?.trim() || null,
          rfqLineId: line.rfqLineId,
          qty: line.qty && line.qty > 0 ? line.qty : 1,
          unitPrice: line.unitPrice,
          costPrice: line.costPrice,
          costVendorName: line.costVendorName?.trim() || undefined,
          aliasName: line.aliasName?.trim() || undefined,
          unit: line.unit?.trim() || undefined,
          customLine: Boolean(line.customLine),
        }))
      );
    }
  } catch {
    // empty body ok
  }

  try {
    const createInput = {
      rfqId: id,
      createdByUserId: session?.user?.id || null,
      productIds,
      quantities,
      productSelectionsOverlay: productSelections,
      lines:
        lines.length > 0
          ? lines.map((line) => ({
              productId: line.productId,
              rfqLineId: line.rfqLineId,
              qty: line.qty,
              unitPrice: line.unitPrice,
              costPrice: line.costPrice,
              costVendorName: line.costVendorName,
              aliasName: line.aliasName,
              unit: line.unit,
              customLine: line.customLine,
            }))
          : undefined,
    };

    if (preview && syncDraft) {
      const draftPreview = await previewSyncDraftQuoteFromRfq(createInput);
      if (draftPreview) {
        return NextResponse.json({ preview: draftPreview }, { status: 200 });
      }
    }

    const timings = {
      rfqMs: 0,
      rfqFetchMs: 0,
      rfqDraftMs: 0,
      matchMs: 0,
      catalogLoadMs: 0,
      stockMs: 0,
      productsMs: 0,
      draftLinesMs: 0,
      quoteNumberMs: 0,
      totalsMs: 0,
      snapMs: 0,
      txMs: 0,
      txLinesMs: 0,
      txHeaderMs: 0,
      txCostsMs: 0,
      txRefetchMs: 0,
      convertSrc: undefined,
    };
    const needsDrawerMatch =
      lines.length === 0 && productIds.length === 0 && !preview;
    const workT0 = performance.now();
    const quote = await Promise.all([
      productSelections && !preview
        ? persistRfqProductSelections(id, productSelections)
        : Promise.resolve(),
      needsDrawerMatch ? ensureActiveCatalogWarm() : Promise.resolve(),
      createQuoteFromRfq(
        syncDraft ? { ...createInput, syncDraft: true } : createInput,
        { timings, deferListCacheInvalidation: true }
      ),
    ]).then(([, , created]) => created);
    const workMs = performance.now() - workT0;
    const totalMs = performance.now() - requestT0;
    const persistMs = timings.txMs || workMs;

    console.info(
      `[convert-quote] rfq=${id} src=${timings.convertSrc ?? "none"} auth=${authMs.toFixed(0)}ms rfq=${timings.rfqMs.toFixed(0)}ms match=${timings.matchMs.toFixed(0)}ms catalog=${timings.catalogLoadMs.toFixed(0)}ms stock=${timings.stockMs.toFixed(0)}ms products=${timings.productsMs.toFixed(0)}ms quoteNum=${timings.quoteNumberMs.toFixed(0)}ms persist=${persistMs.toFixed(0)}ms total=${totalMs.toFixed(0)}ms`
    );

    after(async () => {
      invalidateQuoteListCaches();
      await runDeferredConvertSnapshotPersist(timings).catch((err) => {
        console.error("[convert-quote] deferred snapshot failed", err);
      });
      await markRfqQuoted(id).catch(() => {});
      await logQuoteGeneratedActivity({
        rfqId: id,
        quoteId: quote.id,
        quoteNumber: quote.quoteNumber,
      }).catch(() => {});
    });

    const lineProductIds = [
      ...new Set(
        (
          lines.length > 0
            ? lines
                .map((line) => line.productId?.trim() || null)
                .filter((id): id is string => Boolean(id))
            : productIds
        ).filter(Boolean)
      ),
    ];

    return withServerTiming(
      {
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        updated: syncDraft,
        editorSeed: lineProductIds.length
          ? { productIds: lineProductIds }
          : undefined,
      },
      {
        auth: authMs,
        rfq: timings.rfqMs,
        rfqFetch: timings.rfqFetchMs,
        rfqDraft: timings.rfqDraftMs,
        match: timings.matchMs,
        catalog: timings.catalogLoadMs,
        snap: timings.snapMs ?? 0,
        stock: timings.stockMs,
        products: timings.productsMs,
        draftLines: timings.draftLinesMs,
        quoteNum: timings.quoteNumberMs,
        totals: timings.totalsMs,
        persist: persistMs,
        persistHdr: timings.txHeaderMs,
        persistCosts: timings.txCostsMs,
        persistRefetch: timings.txRefetchMs,
        lines: timings.txLinesMs,
        total: totalMs,
        ...(timings.convertSrc
          ? { src: { dur: 0, desc: timings.convertSrc } }
          : {}),
      },
      { status: syncDraft ? 200 : 201 }
    );
  } catch (e) {
    if (e instanceof QuoteLineValidationError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P22003"
    ) {
      return NextResponse.json(
        {
          error:
            "A line amount is too large to save. Lower quantity or sell price on the oversized line.",
        },
        { status: 400 }
      );
    }
    const message = e instanceof Error ? e.message : "Failed to create quote";
    if (message === "RFQ not found") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (/numeric field overflow|22003|P22003/i.test(message)) {
      return NextResponse.json(
        {
          error:
            "A line amount is too large to save. Lower quantity or sell price on the oversized line.",
        },
        { status: 400 }
      );
    }
    console.error("[convert-quote] failed", e);
    return NextResponse.json(
      { error: "Could not create quote. Please try again." },
      { status: 500 }
    );
  }
}
