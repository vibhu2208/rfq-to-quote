import { activeCatalogFingerprint } from "@/lib/active-catalog";
import { parseStoredProductSelections } from "@/lib/convert-quote-auto-bind";
import { prisma } from "@/lib/prisma";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";
import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";
import { CATALOG_MATCH_LOGIC_VERSION } from "@/lib/rfq-workspace-match-cache";
import { buildAutoMatchQuoteLinesFromHybrid } from "@/lib/convert-quote-match-lines";
import { extractRfqItems, rfqRequirementsFingerprint } from "@/lib/rfq-items";
import {
  storedCatalogBindingAllowed,
  type StoredCatalogProduct,
} from "@/lib/stored-catalog-bind";

export const CONVERT_SUGGESTION_SNAPSHOT_VERSION = 1;

export type ConvertSuggestionSnapshotLine = Pick<
  QuoteFromRfqLine,
  | "productId"
  | "rfqLineId"
  | "qty"
  | "unitPrice"
  | "costPrice"
  | "aliasName"
  | "unit"
  | "customLine"
>;

export type ConvertSuggestionSnapshotLineAlt = {
  productId: string;
  score: number;
};

export type ConvertSuggestionSnapshotLineMatches = {
  rfqLineId: number;
  alternatives: ConvertSuggestionSnapshotLineAlt[];
};

export type ConvertSuggestionSnapshot = {
  v: number;
  logicVersion: string;
  catalogFingerprint: string;
  /** Row updatedAt at write time — optimistic persist only, not freshness. */
  rfqUpdatedAt: string;
  requirementsFingerprint?: string;
  lineAlternatives?: ConvertSuggestionSnapshotLineMatches[];
  lines: ConvertSuggestionSnapshotLine[];
};

type RfqSnapshotCarrier = {
  updatedAt: Date;
  convertSuggestionSnapshot?: unknown;
  productSelections?: unknown;
  parsedSpecs?: unknown;
  subject?: string | null;
  rawText?: string | null;
};

function legacySnapshotMatchesRequirements(
  rfq: Pick<RfqSnapshotCarrier, "parsedSpecs" | "rawText">,
  lines: ConvertSuggestionSnapshotLine[]
): boolean {
  const requirements = extractRfqItems(rfq.parsedSpecs, rfq.rawText ?? "");
  if (requirements.length === 0 || lines.length === 0) return false;
  const byLine = new Map(lines.map((line) => [line.rfqLineId, line]));
  if (byLine.size !== requirements.length) return false;
  for (const req of requirements) {
    const snap = byLine.get(req.lineNumber);
    if (!snap) return false;
    const snapQty = snap.qty > 0 ? snap.qty : 1;
    if (snapQty !== req.quantity) return false;
    const alias = (snap.aliasName ?? "").trim();
    if (alias && alias !== req.description.trim()) return false;
  }
  return true;
}

function snapshotRfqContentIsCurrent(
  rfq: Pick<RfqSnapshotCarrier, "parsedSpecs" | "rawText">,
  parsed: ConvertSuggestionSnapshot
): boolean {
  const hasReqContext =
    rfq.parsedSpecs != null || Boolean(rfq.rawText && rfq.rawText.trim());
  if (!hasReqContext) {
    return true;
  }
  const fp = rfqRequirementsFingerprint(rfq);
  if (parsed.requirementsFingerprint) {
    return parsed.requirementsFingerprint === fp;
  }
  return legacySnapshotMatchesRequirements(rfq, parsed.lines);
}

export function buildConvertSuggestionSnapshot(
  rfqUpdatedAt: Date,
  lines: QuoteFromRfqLine[],
  opts?: {
    requirementsFingerprint?: string;
    lineAlternatives?: ConvertSuggestionSnapshotLineMatches[];
  }
): ConvertSuggestionSnapshot {
  return {
    v: CONVERT_SUGGESTION_SNAPSHOT_VERSION,
    logicVersion: CATALOG_MATCH_LOGIC_VERSION,
    catalogFingerprint: activeCatalogFingerprint(),
    rfqUpdatedAt: rfqUpdatedAt.toISOString(),
    requirementsFingerprint: opts?.requirementsFingerprint,
    lineAlternatives: opts?.lineAlternatives,
    lines: lines
      .filter((line) => line.rfqLineId != null)
      .map((line) => ({
        productId: line.productId,
        rfqLineId: line.rfqLineId,
        qty: line.qty,
        unitPrice: line.unitPrice,
        costPrice: line.costPrice,
        aliasName: line.aliasName,
        unit: line.unit,
        customLine: line.customLine,
      })),
  };
}

export function buildConvertSuggestionSnapshotFromHybrid(
  rfq: RfqSnapshotCarrier,
  hybrid: HybridCatalogMatchResult
): ConvertSuggestionSnapshot {
  const lines = buildSnapshotLinesFromHybridResult(rfq, hybrid);
  const lineAlternatives: ConvertSuggestionSnapshotLineMatches[] = hybrid.itemMatches.map(
    (item) => ({
      rfqLineId: item.requirement.lineNumber,
      alternatives: item.matches.map((match) => ({
        productId: match.product.id,
        score: match.score,
      })),
    })
  );
  return buildConvertSuggestionSnapshot(rfq.updatedAt, lines, {
    requirementsFingerprint: rfqRequirementsFingerprint(rfq),
    lineAlternatives,
  });
}

export function parseConvertSuggestionSnapshot(
  raw: unknown
): ConvertSuggestionSnapshot | null {
  return parseSnapshot(raw);
}

function parseSnapshot(raw: unknown): ConvertSuggestionSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (row.v !== CONVERT_SUGGESTION_SNAPSHOT_VERSION) return null;
  const logicVersion =
    typeof row.logicVersion === "string" ? row.logicVersion : undefined;
  const catalogFingerprint =
    typeof row.catalogFingerprint === "string" ? row.catalogFingerprint : undefined;
  const rfqUpdatedAt =
    typeof row.rfqUpdatedAt === "string" ? row.rfqUpdatedAt : undefined;
  const requirementsFingerprint =
    typeof row.requirementsFingerprint === "string"
      ? row.requirementsFingerprint
      : undefined;
  if (logicVersion != null && logicVersion !== CATALOG_MATCH_LOGIC_VERSION) return null;
  if (!Array.isArray(row.lines)) return null;
  const lines: ConvertSuggestionSnapshotLine[] = [];
  for (const entry of row.lines) {
    if (!entry || typeof entry !== "object") return null;
    const line = entry as Record<string, unknown>;
    const rfqLineId = Number(line.rfqLineId);
    if (!Number.isFinite(rfqLineId) || rfqLineId <= 0) return null;
    const qty = Number(line.qty);
    lines.push({
      productId:
        typeof line.productId === "string" && line.productId.trim()
          ? line.productId.trim()
          : null,
      rfqLineId,
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      unitPrice:
        typeof line.unitPrice === "number" && line.unitPrice > 0
          ? line.unitPrice
          : undefined,
      costPrice:
        typeof line.costPrice === "number" && line.costPrice > 0
          ? line.costPrice
          : undefined,
      aliasName: typeof line.aliasName === "string" ? line.aliasName : undefined,
      unit: typeof line.unit === "string" ? line.unit : undefined,
      customLine: line.customLine ? true : undefined,
    });
  }

  let lineAlternatives: ConvertSuggestionSnapshotLineMatches[] | undefined;
  if (Array.isArray(row.lineAlternatives)) {
    lineAlternatives = [];
    for (const entry of row.lineAlternatives) {
      if (!entry || typeof entry !== "object") return null;
      const block = entry as Record<string, unknown>;
      const rfqLineId = Number(block.rfqLineId);
      if (!Number.isFinite(rfqLineId) || rfqLineId <= 0) return null;
      if (!Array.isArray(block.alternatives)) return null;
      const alternatives: ConvertSuggestionSnapshotLineAlt[] = [];
      for (const alt of block.alternatives) {
        if (!alt || typeof alt !== "object") return null;
        const rowAlt = alt as Record<string, unknown>;
        const productId =
          typeof rowAlt.productId === "string" ? rowAlt.productId.trim() : "";
        if (!productId) continue;
        const score = Number(rowAlt.score);
        alternatives.push({
          productId,
          score: Number.isFinite(score) ? score : 0,
        });
      }
      lineAlternatives.push({ rfqLineId, alternatives });
    }
  }

  return {
    v: CONVERT_SUGGESTION_SNAPSHOT_VERSION,
    logicVersion: logicVersion ?? "",
    catalogFingerprint: catalogFingerprint ?? "",
    rfqUpdatedAt: rfqUpdatedAt ?? "",
    requirementsFingerprint,
    lineAlternatives,
    lines,
  };
}

/** Product ids needed to rebuild /matches from a stored snapshot (lines + alternatives). */
/** Product ids referenced by stored RFQ picks and convert snapshots (for spec re-validation). */
export function collectStoredConvertCatalogProductIds(input: {
  productSelections?: unknown;
  convertSuggestionSnapshot?: unknown;
}): string[] {
  const ids = new Set<string>();
  const stored = parseStoredProductSelections(input.productSelections);
  if (stored) {
    for (const id of Object.values(stored.lineSelection ?? {})) {
      if (typeof id === "string" && id.trim()) ids.add(id.trim());
    }
  }
  for (const id of collectSnapshotCatalogProductIds(input.convertSuggestionSnapshot)) {
    ids.add(id);
  }
  return [...ids];
}

export function collectSnapshotCatalogProductIds(raw: unknown): string[] {
  const parsed = parseSnapshot(raw);
  if (!parsed) return [];
  const ids = new Set<string>();
  for (const line of parsed.lines) {
    if (line.productId) ids.add(line.productId);
  }
  for (const block of parsed.lineAlternatives ?? []) {
    for (const alt of block.alternatives) {
      if (alt.productId) ids.add(alt.productId);
    }
  }
  return [...ids];
}

export function filterIncompatibleSnapshotConvertLines(
  lines: ConvertSuggestionSnapshotLine[],
  rfq: Pick<RfqSnapshotCarrier, "parsedSpecs" | "rawText">,
  productsById?: Map<string, StoredCatalogProduct>
): QuoteFromRfqLine[] {
  if (!productsById?.size) {
    return lines.map((line) => ({ ...line }));
  }
  const requirements = extractRfqItems(rfq.parsedSpecs, rfq.rawText ?? "");
  const reqByLine = new Map(requirements.map((row) => [row.lineNumber, row]));
  return lines.map((line) => {
    if (!line.productId) return { ...line };
    const product = productsById.get(line.productId);
    if (!product) return { ...line };
    const req =
      line.rfqLineId != null ? reqByLine.get(line.rfqLineId) : undefined;
    const requirementText = (line.aliasName || req?.description || "").trim();
    if (!requirementText) return { ...line };
    if (storedCatalogBindingAllowed(requirementText, product)) {
      return { ...line };
    }
    return {
      ...line,
      productId: null,
      matchWeak: true,
    };
  });
}

export function tryConvertLinesFromSuggestionSnapshot(
  rfq: RfqSnapshotCarrier,
  opts?: { productsById?: Map<string, StoredCatalogProduct> }
): QuoteFromRfqLine[] | null {
  const parsed = parseSnapshot(rfq.convertSuggestionSnapshot);
  if (!parsed) return null;
  if (!snapshotRfqContentIsCurrent(rfq, parsed)) return null;
  if (
    parsed.catalogFingerprint &&
    parsed.catalogFingerprint !== activeCatalogFingerprint()
  ) {
    return null;
  }
  if (parsed.lines.length === 0) return null;
  return filterIncompatibleSnapshotConvertLines(parsed.lines, rfq, opts?.productsById);
}

export function convertSuggestionSnapshotIsCurrent(
  rfq: RfqSnapshotCarrier
): boolean {
  return tryConvertLinesFromSuggestionSnapshot(rfq) != null;
}

let snapshotPersistQueryCount = 0;

/** Test hook: assert the snapshot write path issues exactly one SQL statement when it writes. */
export function getSnapshotPersistQueryCountForTests(): number {
  return snapshotPersistQueryCount;
}

export function resetSnapshotPersistQueryCountForTests(): void {
  snapshotPersistQueryCount = 0;
}

export async function persistRfqConvertSuggestionSnapshot(
  rfqId: string,
  snapshot: ConvertSuggestionSnapshot
): Promise<void> {
  const snapshotJson = JSON.stringify(snapshot);
  snapshotPersistQueryCount += 1;
  const rows = await prisma.$executeRaw`
    UPDATE "Rfq"
    SET "convertSuggestionSnapshot" = ${snapshotJson}::jsonb,
        "updatedAt" = "updatedAt"
    WHERE id = ${rfqId}
      AND "updatedAt" = ${snapshot.rfqUpdatedAt}::timestamptz
      AND ("convertSuggestionSnapshot" IS DISTINCT FROM ${snapshotJson}::jsonb)
  `;
  if (rows === 0) {
    console.warn(
      `[convert-snapshot] rfq=${rfqId} persist skipped (stale or unchanged)`
    );
  }
}

/** Pure snapshot lines from an in-hand hybrid match (no DB / stock / re-match). */
export function buildSnapshotLinesFromHybridResult(
  rfq: RfqSnapshotCarrier,
  hybrid: HybridCatalogMatchResult
): QuoteFromRfqLine[] {
  return buildAutoMatchQuoteLinesFromHybrid(hybrid.itemMatches, hybrid.matches, {
    productSelections: null,
    subject: rfq.subject ?? "",
    parsedSpecs: rfq.parsedSpecs,
  });
}

/** One cheap UPDATE when the stored snapshot is stale or missing. Returns write duration (ms). */
export async function persistRfqConvertSuggestionSnapshotIfNeeded(
  rfqId: string,
  rfq: RfqSnapshotCarrier,
  lines: QuoteFromRfqLine[],
  hybrid?: HybridCatalogMatchResult
): Promise<number> {
  const t0 = performance.now();
  if (convertSuggestionSnapshotIsCurrent(rfq)) {
    const parsed = parseSnapshot(rfq.convertSuggestionSnapshot);
    const needsAlts =
      hybrid &&
      (!parsed?.lineAlternatives?.length ||
        parsed.lineAlternatives.some((row) => row.alternatives.length === 0));
    if (!needsAlts) {
      return performance.now() - t0;
    }
  }
  if (lines.length === 0) return performance.now() - t0;
  try {
    const snapshot = hybrid
      ? buildConvertSuggestionSnapshotFromHybrid(rfq, hybrid)
      : buildConvertSuggestionSnapshot(rfq.updatedAt, lines, {
          requirementsFingerprint: rfqRequirementsFingerprint(rfq),
        });
    await persistRfqConvertSuggestionSnapshot(rfqId, snapshot);
  } catch (err) {
    console.error(`[convert-snapshot] rfq=${rfqId} persist failed`, err);
  }
  return performance.now() - t0;
}

/** After /matches — store lines without touching productSelections. */
export async function refreshRfqConvertSuggestionSnapshot(
  rfqId: string,
  rfq: RfqSnapshotCarrier,
  hybrid: HybridCatalogMatchResult
): Promise<number> {
  const lines = buildSnapshotLinesFromHybridResult(rfq, hybrid);
  return persistRfqConvertSuggestionSnapshotIfNeeded(rfqId, rfq, lines, hybrid);
}