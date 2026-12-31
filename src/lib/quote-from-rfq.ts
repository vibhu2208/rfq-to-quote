import type { Prisma, Rfq } from "@prisma/client";
import {
  consumeLastCatalogLoadMs,
  consumeRequestCatalogWaitMs,
  resolveCatalogProductsForQuote,
} from "@/lib/active-catalog";
import { prisma } from "@/lib/prisma";
import { quoteSourceFromRfqChannel } from "@/lib/quote-source";
import { nextQuoteNumber, decimalToNumber } from "@/lib/quotes";
import {
  catalogBaseCost,
  catalogSellPrice,
  resolveQuoteUnitPrice,
} from "@/lib/product-price";
import { extractRfqItems } from "@/lib/rfq-items";
import { matchProductsToRfqItems } from "@/lib/product-match";
import {
  getWorkspaceCatalogMatchSkipAi,
  peekWorkspaceWeightedCatalogMatch,
} from "@/lib/rfq-workspace-match-cache";
import {
  buildAutoMatchQuoteLinesFromHybrid,
  collectStockProductIdsFromItemMatches,
} from "@/lib/convert-quote-match-lines";
import {
  buildSnapshotLinesFromHybridResult,
  collectStoredConvertCatalogProductIds,
  persistRfqConvertSuggestionSnapshotIfNeeded,
  tryConvertLinesFromSuggestionSnapshot,
} from "@/lib/convert-quote-suggestion-snapshot";
import type { StoredCatalogProduct } from "@/lib/stored-catalog-bind";
import { ensureActiveCatalogWarm } from "@/lib/active-catalog";
import {
  partialConvertLinesFromStoredSelections,
  tryConvertLinesFromStoredSelections,
} from "@/lib/convert-quote-stored-lines";
import {
  loadCatalogStockByProductIds,
  type StockLookupTimingBreakdown,
} from "@/lib/inventory-stock-lookup";
import { getDefaultOrgContext } from "@/lib/accounting/context";
import { parseStoredProductSelections } from "@/lib/convert-quote-auto-bind";
import {
  quoteLinePresentation,
  requirementForProduct,
} from "@/lib/quote-line-alias";
import { bulkUpdateQuoteLineItems } from "@/lib/quote-line-bulk-update";
import { touchQuoteUpdatedAtSql } from "@/lib/quote-touch";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import {
  QuoteLineValidationError,
  sanitizeQuoteLinesForCreate,
  type QuoteLineSanitizeInput,
} from "@/lib/quote-line-sanitize";
import { intraStateGstFromTaxable, round2 } from "@/lib/accounting/money";
import {
  draftMergeActionableChanges,
  mergeDraftQuoteLines,
  type DraftMergeChange,
} from "@/lib/quote-draft-merge";
import { dedupeConvertLinesByRfqLineId } from "@/lib/convert-quote-lines";
import { effectiveUnitPrice } from "@/lib/quote-discount";
import { partyBillingSnapshot } from "@/lib/accounting/parties";

export type QuoteFromRfqLine = {
  productId: string | null;
  qty: number;
  unitPrice?: number;
  costPrice?: number;
  costVendorName?: string;
  aliasName?: string;
  unit?: string;
  /** RFQ workspace line — stable key for draft sync merge. */
  rfqLineId?: number;
  /** Client chose a custom / unbound line — do not run catalog auto-match. */
  customLine?: boolean;
  /** True when top catalog hit was skipped as weak/mismatched. */
  matchWeak?: boolean;
};

export type CreateQuoteFromRfqInput = {
  rfqId: string;
  createdByUserId?: string | null;
  productIds?: string[];
  quantities?: Record<string, number>;
  lines?: QuoteFromRfqLine[];
  /** Request-body productSelections overlay (drawer / RFQ page) before DB persist finishes. */
  productSelectionsOverlay?: unknown;
  buyerGstin?: string;
  buyerAddress?: string;
  buyerState?: string;
  /** When set, refresh this draft instead of creating a second quote. */
  updateQuoteId?: string;
  /** Find newest RFQ draft quote in parallel with the RFQ load. */
  syncDraft?: boolean;
};

export { QuoteLineValidationError };

export async function previewSyncDraftQuoteFromRfq(
  input: CreateQuoteFromRfqInput
): Promise<{
  changes: DraftMergeChange[];
  lineCount: number;
  unmatchedExisting: number;
  staleRfqBindings: number;
} | null> {
  const explicit = input.lines || [];
  if (explicit.length === 0 || !explicit.every((l) => typeof l.rfqLineId === "number")) {
    return null;
  }

  const rfq = await prisma.rfq.findUnique({ where: { id: input.rfqId } });
  if (!rfq) throw new Error("RFQ not found");

  const updating =
    input.updateQuoteId != null
      ? await prisma.quote.findFirst({
          where: {
            id: input.updateQuoteId,
            rfqId: rfq.id,
            status: "DRAFT",
          },
        })
      : await prisma.quote.findFirst({
          where: { rfqId: rfq.id, status: "DRAFT" },
          orderBy: { createdAt: "desc" },
        });
  if (!updating) return null;

  const existingRows = await prisma.quoteLineItem.findMany({
    where: { quoteId: updating.id },
    orderBy: { sortOrder: "asc" },
  });

  const productIds = explicit
    .map((l) => l.productId)
    .filter((id): id is string => Boolean(id));
  const products =
    productIds.length > 0 ? await resolveCatalogProductsForQuote(productIds) : [];
  const byId = new Map(products.map((p) => [p.id, p]));

  const { changes, lines, unmatchedExisting, staleRfqBindings } = mergeDraftQuoteLines(
    existingRows.map((row) => ({
      id: row.id,
      rfqLineId: row.rfqLineId,
      productId: row.productId,
      aliasName: row.aliasName,
      description: row.description,
      qty: decimalToNumber(row.qty),
      unit: row.unit,
      unitPrice: decimalToNumber(row.unitPrice),
      costPrice: row.costPrice != null ? decimalToNumber(row.costPrice) : null,
      costVendorName: row.costVendorName,
      discountPercent: decimalToNumber(row.discountPercent ?? 0),
      taxRate: decimalToNumber(row.taxRate),
      sortOrder: row.sortOrder,
      customItem: row.customItem,
    })),
    explicit.map((line) => ({
      rfqLineId: line.rfqLineId!,
      productId: line.productId,
      aliasName: line.aliasName,
      unit: line.unit,
      qty: line.qty,
      unitPrice: line.unitPrice,
      costPrice: line.costPrice,
      costVendorName: line.costVendorName,
    })),
    {
      catalogUnitPrice: (productId) => {
        const product = byId.get(productId);
        return product ? catalogSellPrice(product) : undefined;
      },
    }
  );

  return {
    changes: draftMergeActionableChanges(changes),
    lineCount: lines.length,
    unmatchedExisting,
    staleRfqBindings,
  };
}

export async function syncDraftQuoteFromRfq(
  input: CreateQuoteFromRfqInput,
  opts?: { timings?: CreateQuoteTimings }
) {
  return createQuoteFromRfq({ ...input, syncDraft: true }, opts);
}

export type ConvertMatchSource =
  | "selections"
  | "snapshot"
  | "cache"
  | "hybrid"
  | "lines"
  | "none";

export type CreateQuoteTimings = {
  rfqMs: number;
  rfqFetchMs: number;
  rfqDraftMs: number;
  matchMs: number;
  catalogLoadMs: number;
  stockMs: number;
  productsMs: number;
  draftLinesMs: number;
  quoteNumberMs: number;
  totalsMs: number;
  txMs: number;
  txLinesMs: number;
  txHeaderMs: number;
  txCostsMs: number;
  txRefetchMs: number;
  convertSrc?: ConvertMatchSource;
  snapMs?: number;
  /** Hybrid drawer convert — snapshot UPDATE after quote commit (not beside product load). */
  deferredConvertSnapshot?: {
    rfqId: string;
    rfq: {
      updatedAt: Date;
      convertSuggestionSnapshot?: unknown;
      parsedSpecs?: unknown;
      subject?: string | null;
    };
    lines: QuoteFromRfqLine[];
    hybrid?: import("@/lib/hybrid-catalog-match").HybridCatalogMatchResult;
  };
};

/** Post-response snapshot write (Next `after`); keeps product resolve off a single pooled DB connection. */
export async function runDeferredConvertSnapshotPersist(
  timings?: CreateQuoteTimings
): Promise<void> {
  const deferred = timings?.deferredConvertSnapshot;
  if (!deferred) return;
  delete timings.deferredConvertSnapshot;
  await persistRfqConvertSuggestionSnapshotIfNeeded(
    deferred.rfqId,
    deferred.rfq,
    deferred.lines,
    deferred.hybrid
  );
}

export async function markRfqQuoted(rfqId: string) {
  await prisma.rfq.update({
    where: { id: rfqId },
    data: { status: "QUOTED" },
  });
}

function quoteLineCreateRows(
  quoteId: string,
  lines: Array<{
    productId: string | null;
    description: string;
    aliasName: string;
    qty: number;
    unit: string;
    unitPrice: number;
    costPrice?: number | null;
    costVendorName?: string;
    taxRate: number;
    lineTotal: number;
    sortOrder: number;
    rfqLineId?: number | null;
    discountPercent?: number;
    customItem?: boolean;
    taxInclusive?: boolean;
  }>
) {
  return lines.map((line) => ({
    quoteId,
    productId: line.productId,
    description: line.description,
    aliasName: line.aliasName,
    qty: line.qty,
    unit: line.unit,
    unitPrice: line.unitPrice,
    taxRate: line.taxRate,
    lineTotal: line.lineTotal,
    sortOrder: line.sortOrder,
    rfqLineId: line.rfqLineId ?? null,
    discountPercent: line.discountPercent ?? 0,
    customItem: Boolean(line.customItem ?? !line.productId),
    taxInclusive: Boolean(line.taxInclusive),
    costPrice:
      line.costPrice != null && Number.isFinite(line.costPrice) && line.costPrice > 0
        ? line.costPrice
        : null,
    costVendorName: line.costVendorName?.trim() || "",
  }));
}

export const RFQ_FOR_QUOTE_SELECT = {
  id: true,
  updatedAt: true,
  channel: true,
  customerName: true,
  customerCompany: true,
  customerEmail: true,
  customerPhone: true,
  parsedSpecs: true,
  parsedCategory: true,
  subject: true,
  rawText: true,
  productSelections: true,
  convertSuggestionSnapshot: true,
  assignedToUserId: true,
} as const;

export const RFQ_FOR_QUOTE_SELECT_SLIM = {
  id: true,
  updatedAt: true,
  channel: true,
  customerName: true,
  customerCompany: true,
  customerEmail: true,
  customerPhone: true,
  parsedSpecs: true,
  parsedCategory: true,
  subject: true,
  assignedToUserId: true,
} as const;

function rfqQuoteSelectForInput(input: CreateQuoteFromRfqInput) {
  const explicit = input.lines || [];
  const needsRawForMatch = explicit.some((line) => !line.productId && !line.customLine);
  const drawerConvert =
    explicit.length === 0 && (input.productIds?.length ?? 0) === 0;
  if (
    explicit.length > 0 &&
    explicit.every((line) => typeof line.rfqLineId === "number") &&
    !needsRawForMatch
  ) {
    return drawerConvert
      ? { ...RFQ_FOR_QUOTE_SELECT_SLIM, convertSuggestionSnapshot: true }
      : RFQ_FOR_QUOTE_SELECT_SLIM;
  }
  return RFQ_FOR_QUOTE_SELECT;
}

const DRAFT_QUOTE_FOR_CONVERT_SELECT = {
  id: true,
  quoteNumber: true,
  buyerGstin: true,
  buyerAddress: true,
  buyerState: true,
} as const;

/** Exported for compile-time checks against Prisma.PartySelect. */
export const PARTY_FOR_CONVERT_SELECT = {
  id: true,
  legalName: true,
  tradeName: true,
  gstin: true,
  placeOfSupplyCode: true,
  email: true,
  phone: true,
  addresses: {
    where: { type: "BILLING" as const },
    orderBy: { isDefault: "desc" as const },
    take: 1,
    select: {
      type: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      state: true,
      stateCode: true,
      postalCode: true,
    },
  },
} satisfies Prisma.PartySelect;

export type PartyForConvertSelect = Prisma.PartyGetPayload<{
  select: typeof PARTY_FOR_CONVERT_SELECT;
}>;

/** One round-trip: RFQ fields, linked client (party), and optional newest draft quote. */
async function loadRfqWithDraftForConvert(
  rfqId: string,
  rfqSelect: ReturnType<typeof rfqQuoteSelectForInput>,
  input: Pick<CreateQuoteFromRfqInput, "updateQuoteId" | "syncDraft">
) {
  const needDraft = Boolean(input.updateQuoteId || input.syncDraft);
  const row = await prisma.rfq.findUnique({
    where: { id: rfqId },
    select: {
      ...rfqSelect,
      party: { select: PARTY_FOR_CONVERT_SELECT },
      ...(needDraft
        ? {
            quotes: {
              where: input.updateQuoteId
                ? { id: input.updateQuoteId, status: "DRAFT" }
                : { status: "DRAFT" },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: DRAFT_QUOTE_FOR_CONVERT_SELECT,
            },
          }
        : {}),
    },
  });
  if (!row) return null;
  const party = row.party;
  const quoteRows = "quotes" in row ? row.quotes : undefined;
  const updating = needDraft ? quoteRows?.[0] ?? null : null;
  const { quotes: _quotes, party: _party, ...rfq } = row;
  return { rfq, updating, party };
}

export async function createQuoteFromRfq(
  input: CreateQuoteFromRfqInput,
  opts?: { timings?: CreateQuoteTimings; deferListCacheInvalidation?: boolean }
) {
  const productIds = input.productIds || [];
  const quantities = input.quantities || {};
  const explicitLines = dedupeConvertLinesByRfqLineId(input.lines || []);

  const linesNeedingCatalogMatchEarly = explicitLines.filter(
    (line) => !line.productId && !line.customLine
  );
  const parallelOnlyLineIds =
    linesNeedingCatalogMatchEarly.length > 0 &&
    linesNeedingCatalogMatchEarly.every((line) => line.rfqLineId != null)
      ? linesNeedingCatalogMatchEarly.map((line) => line.rfqLineId as number)
      : undefined;
  const rfqSelect = rfqQuoteSelectForInput({ ...input, lines: explicitLines });
  const rfqT0 = performance.now();
  const [loaded] = await Promise.all([
    loadRfqWithDraftForConvert(input.rfqId, rfqSelect, input),
    explicitLines.length === 0 && productIds.length === 0
      ? ensureActiveCatalogWarm()
      : Promise.resolve(),
  ]);
  if (!loaded) throw new Error("RFQ not found");
  const { rfq, updating, party } = loaded;
  const rfqLoadMs = performance.now() - rfqT0;
  const rfqFetchMs = rfqLoadMs;
  const rfqDraftMs = 0;

  const needsNewNumber = !updating?.quoteNumber;

  const selectionsSource =
    input.productSelectionsOverlay !== undefined
      ? input.productSelectionsOverlay
      : "productSelections" in rfq
        ? rfq.productSelections
        : null;
  const rfqForStoredLines = {
    parsedSpecs: rfq.parsedSpecs,
    rawText:
      "rawText" in rfq && typeof rfq.rawText === "string" ? rfq.rawText : "",
    productSelections: selectionsSource,
  };
  let storedConvertProductsById: Map<string, StoredCatalogProduct> | undefined;
  if (explicitLines.length === 0 && productIds.length === 0) {
    const storedProductIds = collectStoredConvertCatalogProductIds({
      productSelections: selectionsSource,
      convertSuggestionSnapshot:
        "convertSuggestionSnapshot" in rfq
          ? rfq.convertSuggestionSnapshot
          : null,
    });
    if (storedProductIds.length > 0) {
      const rows = await resolveCatalogProductsForQuote(storedProductIds);
      storedConvertProductsById = new Map(
        rows.map((p) => [p.id, { name: p.name, description: p.description }])
      );
    }
  }
  const storedConvertOpts = storedConvertProductsById
    ? { productsById: storedConvertProductsById }
    : undefined;
  const storedAutoLines =
    explicitLines.length === 0 && productIds.length === 0
      ? tryConvertLinesFromStoredSelections(rfqForStoredLines, storedConvertOpts)
      : null;
  const partialStored =
    storedAutoLines == null && explicitLines.length === 0 && productIds.length === 0
      ? partialConvertLinesFromStoredSelections(rfqForStoredLines, storedConvertOpts)
      : null;
  const snapshotLines =
    storedAutoLines == null &&
    explicitLines.length === 0 &&
    productIds.length === 0
      ? tryConvertLinesFromSuggestionSnapshot(rfq, storedConvertOpts)
      : null;

  const matchT0 = performance.now();
  const matchPromise = storedAutoLines
    ? Promise.resolve(storedAutoLines)
    : snapshotLines
      ? Promise.resolve(snapshotLines)
    : partialStored && partialStored.missingLineIds.length === 0
      ? Promise.resolve(partialStored.lines)
      : partialStored && partialStored.missingLineIds.length > 0
        ? autoMatchQuoteLines(input.rfqId, {
            rfq,
            onlyLineIds: partialStored.missingLineIds,
            timings: opts?.timings,
          }).then((matched) => {
            const byLine = new Map(
              matched
                .filter((line) => line.rfqLineId != null)
                .map((line) => [line.rfqLineId as number, line])
            );
            return [
              ...partialStored.lines,
              ...partialStored.missingLineIds
                .map((id) => byLine.get(id))
                .filter((line): line is QuoteFromRfqLine => Boolean(line)),
            ];
          })
      : explicitLines.length === 0 && productIds.length === 0
        ? autoMatchQuoteLines(input.rfqId, { rfq, timings: opts?.timings })
        : linesNeedingCatalogMatchEarly.length > 0
          ? autoMatchQuoteLines(input.rfqId, {
              onlyLineIds: parallelOnlyLineIds,
              rfq,
              timings: opts?.timings,
            })
          : Promise.resolve(null);
  const parallelAutoMatch = await matchPromise;
  if (opts?.timings) {
    opts.timings.rfqMs = rfqLoadMs;
    opts.timings.rfqFetchMs = rfqFetchMs;
    opts.timings.rfqDraftMs = rfqDraftMs;
    opts.timings.matchMs =
      storedAutoLines != null ||
      snapshotLines != null ||
      (partialStored != null && partialStored.missingLineIds.length === 0)
        ? 0
        : parallelAutoMatch
          ? performance.now() - matchT0
          : 0;
    if (!opts.timings.convertSrc) {
      if (storedAutoLines != null) opts.timings.convertSrc = "selections";
      else if (snapshotLines != null) opts.timings.convertSrc = "snapshot";
      else if (
        partialStored != null &&
        partialStored.missingLineIds.length === 0
      ) {
        opts.timings.convertSrc = "selections";
      } else if (parallelAutoMatch) {
        opts.timings.convertSrc = "hybrid";
      } else if (explicitLines.length > 0 || productIds.length > 0) {
        opts.timings.convertSrc = "lines";
      } else {
        opts.timings.convertSrc = "none";
      }
    }
  }

  const specs = rfq.parsedSpecs as Record<string, unknown> | null;
  const meta = (specs?._meta as { summary?: string } | undefined) || {};
  const rawText =
    "rawText" in rfq && typeof rfq.rawText === "string" ? rfq.rawText : "";
  const requirementItems = extractRfqItems(specs, rawText || undefined);
  const defaultQty =
    typeof specs?.quantity === "number" && specs.quantity > 0 ? specs.quantity : 1;

  type LineCreate = {
    taxInclusive?: boolean;
    productId: string | null;
    description: string;
    aliasName: string;
    qty: number;
    unit: string;
    unitPrice: number;
    costPrice?: number | null;
    costVendorName?: string;
    taxRate: number;
    lineTotal: number;
    sortOrder: number;
    rfqLineId?: number | null;
    id?: string;
    discountPercent?: number;
    customItem?: boolean;
  };

  const canMergeDraft =
    Boolean(updating) &&
    explicitLines.length > 0 &&
    explicitLines.every((l) => typeof l.rfqLineId === "number");
  let mergedDraft = false;
  let lines: LineCreate[] = [];

  const buildLine = (
    p: {
      id: string;
      name: string;
      description: string;
      unit: string;
      offerPrice: unknown;
      lastPrice?: unknown;
      basePrice?: unknown;
      taxRate: unknown;
    },
    qty: number,
    sortOrder: number,
    unitPriceOverride?: number,
    client?: {
      name?: string;
      code?: string | null;
      brand?: string | null;
      model?: string | null;
      unit?: string | null;
      extraNotes?: string | null;
    },
    cost?: {
      price?: number;
      vendorName?: string;
    }
  ): LineCreate => {
    const unitPrice = resolveQuoteUnitPrice(unitPriceOverride, p);
    const catalogCost = catalogBaseCost(p);
    const taxRate = decimalToNumber(p.taxRate);
    const presented = quoteLinePresentation({
      clientName: client?.name,
      clientCode: client?.code,
      clientBrand: client?.brand,
      clientModel: client?.model,
      clientUnit: client?.unit,
      extraNotes: client?.extraNotes,
      catalogName: p.name,
      catalogDescription: p.description || "",
      catalogUnit: p.unit,
    });
    return {
      productId: p.id,
      description: presented.description,
      aliasName: presented.aliasName,
      qty,
      unit: presented.unit,
      unitPrice,
      costPrice:
        cost?.price != null && Number.isFinite(cost.price) && cost.price > 0
          ? cost.price
          : catalogCost > 0
            ? catalogCost
            : null,
      costVendorName: cost?.vendorName?.trim() || "",
      taxRate,
      lineTotal: round2(qty * unitPrice),
      sortOrder,
    };
  };

  let lineRequests: QuoteFromRfqLine[] =
    explicitLines.length > 0
      ? explicitLines.map((line) => ({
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
      : productIds.map((pid) => ({
          productId: pid,
          qty: quantities[pid] ?? defaultQty,
        }));

  if (lineRequests.length === 0 && parallelAutoMatch) {
    lineRequests = parallelAutoMatch;
  } else if (lineRequests.length > 0 && parallelAutoMatch) {
    const boundByLine = new Map(
      parallelAutoMatch
        .filter((line) => line.rfqLineId != null && line.productId)
        .map((line) => [line.rfqLineId as number, line])
    );
    lineRequests = lineRequests.map((line) => {
      if (line.productId || line.customLine || line.rfqLineId == null) return line;
      const bound = boundByLine.get(line.rfqLineId);
      if (!bound?.productId) return line;
      return {
        ...line,
        productId: bound.productId,
        unitPrice:
          line.unitPrice != null && line.unitPrice > 0
            ? line.unitPrice
            : bound.unitPrice,
        costPrice:
          line.costPrice != null && line.costPrice > 0
            ? line.costPrice
            : bound.costPrice,
      };
    });
  }

  if (canMergeDraft) {
    mergedDraft = true;
    const mergeProductIds = explicitLines
      .map((l) => l.productId)
      .filter((id): id is string => Boolean(id));
    const draftLinesT0 = performance.now();
    const [existingRows, mergeProducts] = await Promise.all([
      prisma.quoteLineItem.findMany({
        where: { quoteId: updating!.id },
        orderBy: { sortOrder: "asc" },
      }),
      mergeProductIds.length
        ? resolveCatalogProductsForQuote(mergeProductIds)
        : Promise.resolve([]),
    ]);
    if (opts?.timings) {
      opts.timings.draftLinesMs = performance.now() - draftLinesT0;
      opts.timings.productsMs = opts.timings.draftLinesMs;
    }
    const mergeById = new Map(mergeProducts.map((p) => [p.id, p]));
    const claimed = new Set<number>();
    const { lines: merged } = mergeDraftQuoteLines(
      existingRows.map((row) => ({
        id: row.id,
        rfqLineId: row.rfqLineId,
        productId: row.productId,
        aliasName: row.aliasName,
        description: row.description,
        qty: decimalToNumber(row.qty),
        unit: row.unit,
        unitPrice: decimalToNumber(row.unitPrice),
        costPrice: row.costPrice != null ? decimalToNumber(row.costPrice) : null,
        costVendorName: row.costVendorName,
        discountPercent: decimalToNumber(row.discountPercent ?? 0),
        taxRate: decimalToNumber(row.taxRate),
        sortOrder: row.sortOrder,
        customItem: row.customItem,
      })),
      explicitLines.map((line) => ({
        rfqLineId: line.rfqLineId!,
        productId: line.productId,
        aliasName: line.aliasName,
        unit: line.unit,
        qty: line.qty,
        unitPrice: line.unitPrice,
        costPrice: line.costPrice,
        costVendorName: line.costVendorName,
      })),
      {
        catalogUnitPrice: (productId) => {
          const product = mergeById.get(productId);
          return product ? catalogSellPrice(product) : undefined;
        },
      }
    );

    lines = merged.map((row) => {
      const requirement =
        row.rfqLineId != null
          ? requirementItems.find((r) => r.lineNumber === row.rfqLineId) ??
            requirementItems[row.sortOrder - 1]
          : requirementItems[row.sortOrder - 1];
      if (!row.productId) {
        const presented = quoteLinePresentation({
          clientName: row.aliasName || requirement?.description || "From RFQ",
          clientCode: requirement?.code,
          clientBrand: requirement?.brand,
          clientModel: requirement?.model,
          clientUnit: row.unit || requirement?.unit,
          extraNotes: requirement?.extraNotes,
          catalogName: row.aliasName || requirement?.description || "From RFQ",
        });
        return {
          id: row.id,
          productId: null,
          description: presented.description,
          aliasName: presented.aliasName,
          qty: row.qty,
          unit: presented.unit,
          unitPrice: row.unitPrice,
          costPrice: row.costPrice,
          costVendorName: row.costVendorName || "",
          taxRate: row.taxRate,
          discountPercent: row.discountPercent,
          customItem: row.customItem ?? true,
          lineTotal: row.lineTotal,
          sortOrder: row.sortOrder,
          rfqLineId: row.rfqLineId ?? null,
        };
      }

      const p = mergeById.get(row.productId);
      if (!p) {
        return {
          id: row.id,
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: row.qty,
          unit: row.unit,
          unitPrice: row.unitPrice,
          costPrice: row.costPrice,
          costVendorName: row.costVendorName || "",
          taxRate: row.taxRate,
          discountPercent: row.discountPercent,
          customItem: row.customItem,
          lineTotal: row.lineTotal,
          sortOrder: row.sortOrder,
          rfqLineId: row.rfqLineId ?? null,
        };
      }

      const fromRequirement = requirementForProduct({
        productId: p.id,
        lineIndex: row.sortOrder - 1,
        requirements: requirementItems,
        topMatchProductIds: explicitLines
          .map((req) => req.productId)
          .filter((id): id is string => Boolean(id)),
        claimed,
      });
      const built = buildLine(
        p,
        row.qty,
        row.sortOrder,
        row.unitPrice > 0 ? row.unitPrice : undefined,
        {
          name: row.aliasName || fromRequirement?.description,
          code: fromRequirement?.code,
          brand: fromRequirement?.brand,
          model: fromRequirement?.model,
          unit: row.unit || fromRequirement?.unit,
          extraNotes: fromRequirement?.extraNotes,
        },
        {
          price: row.costPrice ?? undefined,
          vendorName: row.costVendorName,
        }
      );
      return {
        ...built,
        id: row.id,
        rfqLineId: row.rfqLineId ?? null,
        unitPrice: row.unitPrice > 0 ? row.unitPrice : built.unitPrice,
        discountPercent: row.discountPercent,
        customItem: row.customItem,
        lineTotal:
          row.lineTotal > 0
            ? row.lineTotal
            : round2(row.qty * (row.unitPrice > 0 ? row.unitPrice : built.unitPrice)),
      };
    });
  } else if (lineRequests.length > 0) {
    const ids = lineRequests
      .map((l) => l.productId)
      .filter((id): id is string => Boolean(id));
    const productsT0 = performance.now();
    const products = ids.length ? await resolveCatalogProductsForQuote(ids) : [];
    if (opts?.timings) {
      opts.timings.productsMs = performance.now() - productsT0;
    }
    const byId = new Map(products.map((p) => [p.id, p]));
    const claimed = new Set<number>();
    const topMatchProductIds =
      lineRequests.length === requirementItems.length
        ? lineRequests.map((req) => req.productId)
        : [];
    lines = lineRequests.map((req, i) => {
      const qty = req.qty > 0 ? req.qty : 1;
      if (!req.productId) {
        const requirement = requirementItems[i];
        const presented = quoteLinePresentation({
          clientName: req.aliasName || requirement?.description || "From RFQ",
          clientCode: requirement?.code,
          clientBrand: requirement?.brand,
          clientModel: requirement?.model,
          clientUnit: req.unit || requirement?.unit,
          extraNotes: requirement?.extraNotes,
          catalogName: req.aliasName || requirement?.description || "From RFQ",
        });
        const unitPrice =
          req.unitPrice != null && req.unitPrice > 0
            ? req.unitPrice
            : requirement?.unitPrice != null && requirement.unitPrice > 0
              ? requirement.unitPrice
              : 0;
        const taxRate =
          requirement?.taxRate != null && requirement.taxRate >= 0
            ? requirement.taxRate
            : 18;
        return {
          productId: null,
          description: presented.description,
          aliasName: presented.aliasName,
          qty,
          unit: presented.unit,
          unitPrice,
          taxRate,
          lineTotal: round2(qty * unitPrice),
          sortOrder: i,
          rfqLineId: req.rfqLineId ?? null,
          customItem: Boolean(req.customLine ?? true),
        } satisfies LineCreate;
      }

      const p = byId.get(req.productId);
      if (!p) {
        const presented = quoteLinePresentation({
          clientName: req.aliasName || "From RFQ",
          catalogName: req.aliasName || "From RFQ",
          clientUnit: req.unit,
        });
        return {
          productId: null,
          description: presented.description,
          aliasName: presented.aliasName,
          qty,
          unit: presented.unit,
          unitPrice: 0,
          taxRate: 18,
          lineTotal: 0,
          sortOrder: i,
          rfqLineId:
            req.rfqLineId ??
            requirementItems[i]?.lineNumber ??
            null,
        } satisfies LineCreate;
      }
      const fromRequirement = requirementForProduct({
        productId: p.id,
        lineIndex: i,
        requirements: requirementItems,
        topMatchProductIds: topMatchProductIds.filter(
          (id): id is string => Boolean(id)
        ),
        claimed,
      });
      const built = buildLine(
        p,
        qty,
        i,
        req.unitPrice,
        {
          name: req.aliasName || fromRequirement?.description,
          code: fromRequirement?.code,
          brand: fromRequirement?.brand,
          model: fromRequirement?.model,
          unit: req.unit || fromRequirement?.unit,
          extraNotes: fromRequirement?.extraNotes,
        },
        {
          price: req.costPrice,
          vendorName: req.costVendorName,
        }
      );
      return {
        ...built,
        rfqLineId:
          req.rfqLineId ??
          fromRequirement?.lineNumber ??
          requirementItems[i]?.lineNumber ??
          null,
      };
    });
  }

  if (lines.length === 0 && requirementItems.length > 1) {
    lines = requirementItems.map((item, i) => {
      const presented = quoteLinePresentation({
        clientName: item.description,
        clientCode: item.code,
        clientBrand: item.brand,
        clientModel: item.model,
        clientUnit: item.unit,
        extraNotes: item.extraNotes,
        catalogName: item.description,
      });
      const unitPrice =
        item.unitPrice != null && item.unitPrice > 0 ? item.unitPrice : 0;
      const taxRate =
        item.taxRate != null && item.taxRate >= 0 ? item.taxRate : 18;
      return {
        productId: null,
        description: presented.description,
        aliasName: presented.aliasName,
        qty: item.quantity,
        unit: presented.unit,
        unitPrice,
        taxRate,
        lineTotal: round2(item.quantity * unitPrice),
        sortOrder: i,
        rfqLineId: item.lineNumber,
      };
    });
  }

  if (lines.length === 0) {
    const descParts = [
      rfq.parsedCategory || "RFQ line",
      typeof specs?.description === "string" ? specs.description : null,
      typeof specs?.brand === "string" ? `Brand: ${specs.brand}` : null,
      meta.summary || null,
    ].filter(Boolean);
    lines = [
      {
        productId: null,
        description: "",
        aliasName: descParts.join(" — ") || rfq.subject || "From RFQ",
        qty: defaultQty,
        unit: typeof specs?.unit === "string" ? specs.unit : "pcs",
        unitPrice: 0,
        taxRate: 18,
        lineTotal: 0,
        sortOrder: 0,
      },
    ];
  }

  // A re-sync rebuilds rows, so carry each kept line's "price includes tax" tick.
  if (mergedDraft && updating) {
    const ticked = await prisma.quoteLineItem.findMany({
      where: { quoteId: updating.id, taxInclusive: true },
      select: { id: true },
    });
    const tickedIds = new Set(ticked.map((row) => row.id));
    lines = lines.map((line) => ({
      ...line,
      taxInclusive: Boolean(line.id && tickedIds.has(line.id)),
    }));
  }

  lines = sanitizeQuoteLinesForCreate(lines as QuoteLineSanitizeInput[]);

  const totalsT0 = performance.now();
  const subtotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  let cgstAmount = 0;
  let sgstAmount = 0;
  for (const line of lines) {
    let half = intraStateGstFromTaxable(line.lineTotal, line.taxRate);
    if ((line as { taxInclusive?: boolean }).taxInclusive) {
      const gross = round2(line.qty * effectiveUnitPrice(line.unitPrice, line.discountPercent));
      const tax = round2(gross - line.lineTotal);
      const cgst = round2(tax / 2);
      half = { cgstAmount: cgst, sgstAmount: round2(tax - cgst), taxAmount: tax };
    }
    cgstAmount = round2(cgstAmount + half.cgstAmount);
    sgstAmount = round2(sgstAmount + half.sgstAmount);
  }
  const gstAmount = round2(cgstAmount + sgstAmount);
  const grandTotal = round2(subtotal + gstAmount);
  if (opts?.timings) opts.timings.totalsMs = performance.now() - totalsT0;

  const partyBilling = party ? partyBillingSnapshot(party).address : null;

  const header = {
    buyerName: rfq.customerName,
    buyerCompany: rfq.customerCompany,
    buyerEmail: rfq.customerEmail,
    buyerPhone: rfq.customerPhone,
    buyerGstin:
      input.buyerGstin ||
      updating?.buyerGstin ||
      party?.gstin?.trim() ||
      "",
    buyerAddress:
      input.buyerAddress ||
      updating?.buyerAddress ||
      partyBilling?.line1?.trim() ||
      "",
    buyerState:
      input.buyerState ||
      updating?.buyerState ||
      partyBilling?.state?.trim() ||
      "",
    withGst: true,
    subtotal,
    gstAmount,
    cgstAmount,
    sgstAmount,
    grandTotal,
  };

  const txT0 = performance.now();
  let lineWriteMs = 0;
  let headerMs = 0;
  let costsMs = 0;

  let quote: { id: string; quoteNumber: string };

  if (!updating) {
    quote = await prisma.$transaction(async (tx) => {
      const quoteNumberT0 = performance.now();
      const allocatedNumber = await nextQuoteNumber(tx);
      if (opts?.timings && needsNewNumber) {
        opts.timings.quoteNumberMs = performance.now() - quoteNumberT0;
      }

      const headerT0 = performance.now();
      const created = await tx.quote.create({
        data: {
          quoteNumber: allocatedNumber,
          status: "DRAFT",
          rfqId: rfq.id,
          ownerUserId: rfq.assignedToUserId || input.createdByUserId || null,
          notes: "",
          ...header,
          source: quoteSourceFromRfqChannel(rfq.channel),
        },
      });
      if (lines.length > 0) {
        await tx.quoteLineItem.createMany({
          data: quoteLineCreateRows(created.id, lines),
        });
      }
      headerMs = performance.now() - headerT0;
      lineWriteMs = headerMs;

      return {
        id: created.id,
        quoteNumber: created.quoteNumber || allocatedNumber,
      };
    });
  } else if (mergedDraft) {
    const allocatedNumber = updating.quoteNumber;
    const quoteId = updating.id;
    const keepIds = lines.map((line) => line.id).filter(Boolean) as string[];
    const toCreate = lines.filter((line) => !line.id);
    const toUpdate = lines.filter((line) => line.id) as Array<
      LineCreate & { id: string }
    >;

    const headerT0 = performance.now();
    await prisma.$transaction(async (tx) => {
      await tx.quote.update({ where: { id: quoteId }, data: header });
      if (keepIds.length > 0) {
        await tx.quoteLineItem.deleteMany({
          where: { quoteId, id: { notIn: keepIds } },
        });
      } else {
        await tx.quoteLineItem.deleteMany({ where: { quoteId } });
      }
      if (toCreate.length > 0) {
        await tx.quoteLineItem.createMany({
          data: quoteLineCreateRows(quoteId, toCreate),
        });
      }
      if (toUpdate.length > 0) {
        await bulkUpdateQuoteLineItems(
          tx,
          toUpdate.map((line) => ({
            id: line.id,
            productId: line.productId,
            description: line.description,
            aliasName: line.aliasName,
            qty: line.qty,
            unit: line.unit,
            unitPrice: line.unitPrice,
            taxRate: line.taxRate,
            lineTotal: line.lineTotal,
            sortOrder: line.sortOrder,
            rfqLineId: line.rfqLineId ?? null,
            discountPercent: line.discountPercent ?? 0,
            customItem: Boolean(line.customItem),
            taxInclusive: Boolean(line.taxInclusive),
            costPrice: line.costPrice,
            costVendorName: line.costVendorName,
          }))
        );
      }
      await touchQuoteUpdatedAtSql(tx, quoteId);
    });
    headerMs = performance.now() - headerT0;
    lineWriteMs = headerMs;
    costsMs = 0;
    quote = { id: quoteId, quoteNumber: allocatedNumber };
  } else {
    const allocatedNumber = updating.quoteNumber;
    const quoteId = updating.id;
    const headerT0 = performance.now();
    const batch: Prisma.PrismaPromise<unknown>[] = [
      prisma.quote.update({ where: { id: quoteId }, data: header }),
      prisma.quoteLineItem.deleteMany({ where: { quoteId } }),
    ];
    if (lines.length > 0) {
      batch.push(
        prisma.quoteLineItem.createMany({
          data: quoteLineCreateRows(quoteId, lines),
        })
      );
    }
    await prisma.$transaction(batch);
    headerMs = performance.now() - headerT0;
    lineWriteMs = headerMs;
    quote = { id: quoteId, quoteNumber: allocatedNumber };
  }

  const txDone = performance.now() - txT0;
  if (opts?.timings) {
    opts.timings.txMs = txDone;
    opts.timings.txLinesMs = lineWriteMs;
    opts.timings.txHeaderMs = headerMs;
    opts.timings.txCostsMs = costsMs;
    opts.timings.txRefetchMs = 0;
  }

  if (!opts?.deferListCacheInvalidation) {
    invalidateQuoteListCaches();
  }
  return quote;
}

export async function logQuoteGeneratedActivity(input: {
  rfqId: string;
  quoteId: string;
  quoteNumber: string;
}) {
  const { logLeadActivity } = await import("@/lib/leads/activity");
  await logLeadActivity({
    rfqId: input.rfqId,
    type: "QUOTE_GENERATED",
    title: `Quote ${input.quoteNumber} created`,
    meta: { quoteId: input.quoteId, quoteNumber: input.quoteNumber },
  });
}

export async function autoMatchQuoteLines(
  rfqId: string,
  opts?: {
    onlyLineIds?: number[];
    rfq?: Pick<
      Rfq,
      "updatedAt" | "parsedCategory" | "parsedSpecs" | "subject"
    > & {
      rawText?: string | null;
      productSelections?: unknown;
      convertSuggestionSnapshot?: unknown;
    };
    timings?: Pick<
      CreateQuoteTimings,
      "catalogLoadMs" | "stockMs" | "convertSrc" | "deferredConvertSnapshot"
    >;
  }
): Promise<QuoteFromRfqLine[]> {
  const rfq =
    opts?.rfq ??
    (await prisma.rfq.findUnique({
      where: { id: rfqId },
      select: {
        updatedAt: true,
        parsedCategory: true,
        parsedSpecs: true,
        subject: true,
        rawText: true,
        productSelections: true,
        convertSuggestionSnapshot: true,
      },
    }));
  if (!rfq) return [];

  const partial = Boolean(opts?.onlyLineIds?.length);
  const storedSelections = parseStoredProductSelections(
    "productSelections" in rfq ? rfq.productSelections : null
  );

  if (!partial && !storedSelections) {
    const peeked = peekWorkspaceWeightedCatalogMatch(rfqId, rfq);
    if (peeked) {
      if (opts?.timings) {
        opts.timings.catalogLoadMs = 0;
        opts.timings.convertSrc = "cache";
      }
      const stockT0 = performance.now();
      const { warehouseId } = await getDefaultOrgContext();
      const stockBreakdown: StockLookupTimingBreakdown = {
        orgMs: 0,
        queryMs: 0,
        foldMs: 0,
        productCount: 0,
      };
      const stockByProduct = await loadCatalogStockByProductIds(
        collectStockProductIdsFromItemMatches(peeked.itemMatches),
        {
          warehouseId,
          timings: stockBreakdown,
          logLabel: `rfq=${rfqId} src=cache`,
        }
      );
      if (opts?.timings) {
        opts.timings.stockMs = performance.now() - stockT0;
      }
      const cachedLines = buildAutoMatchQuoteLinesFromHybrid(
        peeked.itemMatches,
        peeked.matches,
        {
          productSelections: null,
          stockLookup: (id) => stockByProduct.get(id),
          subject: rfq.subject ?? "",
          parsedSpecs: rfq.parsedSpecs,
        }
      );
      if (opts?.timings) {
        opts.timings.deferredConvertSnapshot = {
          rfqId,
          rfq,
          lines: buildSnapshotLinesFromHybridResult(rfq, peeked),
          hybrid: peeked,
        };
      }
      return cachedLines;
    }

    const snapshotProductIds = collectStoredConvertCatalogProductIds({
      productSelections: null,
      convertSuggestionSnapshot:
        "convertSuggestionSnapshot" in rfq ? rfq.convertSuggestionSnapshot : null,
    });
    const snapshotProductsById =
      snapshotProductIds.length > 0
        ? new Map(
            (
              await resolveCatalogProductsForQuote(snapshotProductIds)
            ).map((p) => [p.id, { name: p.name, description: p.description }])
          )
        : undefined;
    const fromDb = tryConvertLinesFromSuggestionSnapshot(rfq, snapshotProductsById
      ? { productsById: snapshotProductsById }
      : undefined);
    if (fromDb) {
      if (opts?.timings) {
        opts.timings.catalogLoadMs = 0;
        opts.timings.stockMs = 0;
        opts.timings.convertSrc = "snapshot";
      }
      return fromDb;
    }
  }

  const rawText = "rawText" in rfq ? rfq.rawText ?? "" : "";
  const orgCtxPromise = getDefaultOrgContext();
  const hybrid = await getWorkspaceCatalogMatchSkipAi(
    rfqId,
    { ...rfq, rawText },
    partial ? { onlyLineNumbers: opts!.onlyLineIds } : undefined
  );
  if (opts?.timings) {
    opts.timings.catalogLoadMs =
      consumeRequestCatalogWaitMs() + consumeLastCatalogLoadMs();
    opts.timings.convertSrc = "hybrid";
  }
  const stockT0 = performance.now();
  const { warehouseId } = await orgCtxPromise;
  const stockBreakdown: StockLookupTimingBreakdown = {
    orgMs: 0,
    queryMs: 0,
    foldMs: 0,
    productCount: 0,
  };
  const stockMap = await loadCatalogStockByProductIds(
    collectStockProductIdsFromItemMatches(hybrid.itemMatches),
    {
      warehouseId,
      timings: stockBreakdown,
      logLabel: `rfq=${rfqId} src=hybrid`,
    }
  );
  if (opts?.timings) {
    opts.timings.stockMs = performance.now() - stockT0;
  }

  const lines = buildAutoMatchQuoteLinesFromHybrid(
    hybrid.itemMatches,
    hybrid.matches,
    {
      productSelections: storedSelections,
      stockLookup: (id) => stockMap.get(id),
      onlyLineIds: opts?.onlyLineIds,
      subject: rfq.subject ?? "",
      parsedSpecs: rfq.parsedSpecs,
    }
  );

  if (!partial && !storedSelections && opts?.timings) {
    opts.timings.deferredConvertSnapshot = {
      rfqId,
      rfq,
      lines: buildSnapshotLinesFromHybridResult(rfq, hybrid),
      hybrid,
    };
  }

  return lines;
}

export type ExtractedQuoteItem = {
  productName: string;
  model?: string;
  brand?: string;
  code?: string;
  extraNotes?: string;
  quantity: number;
  unit: string;
  unitPrice?: number;
};

/** Match extracted screenshot/document lines to catalog products and use last/offer price. */
export async function catalogLinesFromExtractedItems(items: ExtractedQuoteItem[]) {
  if (items.length === 0) return [];

  const products = await prisma.product.findMany({ where: { active: true } });
  const parsedSpecs = {
    items: items.map((item) => ({
      description: item.productName || item.code || "",
      productName: item.productName,
      model: item.model,
      brand: item.brand,
      code: item.code,
      extraNotes: item.extraNotes,
      quantity: item.quantity,
      unit: item.unit,
      ...(item.unitPrice != null && item.unitPrice > 0
        ? { unitPrice: item.unitPrice }
        : {}),
    })),
  };
  const rawText = items
    .map(
      (item) =>
        `• ${[item.productName, item.model].filter(Boolean).join(" ")} – ${
          item.quantity > 0 ? item.quantity : 1
        } ${item.unit || "pcs"}`
    )
    .join("\n");

  const itemMatches = matchProductsToRfqItems(products, { parsedSpecs, rawText });

  return items.map((item, i) => {
    const top = itemMatches[i]?.matches[0];
    const qty = item.quantity > 0 ? item.quantity : 1;
    const presented = quoteLinePresentation({
      clientName: item.productName,
      clientCode: item.code,
      clientBrand: item.brand,
      clientModel: item.model,
      clientUnit: item.unit,
      extraNotes: item.extraNotes,
      catalogName: top?.product.name || "From document",
      catalogDescription: top
        ? products.find((p) => p.id === top.product.id)?.description || ""
        : "",
      catalogUnit: top?.product.unit,
    });

    const sheetPrice =
      item.unitPrice != null && item.unitPrice > 0 ? item.unitPrice : 0;

    if (top && top.score >= 6) {
      const full = products.find((p) => p.id === top.product.id);
      const catalogPrice = full ? catalogSellPrice(full) : top.product.offerPrice;
      // Spreadsheet / document rate wins over catalog when present.
      const unitPrice = sheetPrice > 0 ? sheetPrice : catalogPrice;
      return {
        productId: top.product.id,
        description: presented.description,
        aliasName: presented.aliasName,
        qty,
        unit: presented.unit,
        unitPrice,
        taxRate: top.product.taxRate || 18,
      };
    }

    return {
      productId: null,
      description: presented.description,
      aliasName: presented.aliasName,
      qty,
      unit: presented.unit,
      unitPrice: sheetPrice,
      taxRate: 18,
    };
  });
}
