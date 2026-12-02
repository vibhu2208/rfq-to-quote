import { activeCatalogFingerprint } from "@/lib/active-catalog";
import { prisma } from "@/lib/prisma";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";
import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";
import { CATALOG_MATCH_LOGIC_VERSION } from "@/lib/rfq-workspace-match-cache";
import { buildAutoMatchQuoteLinesFromHybrid } from "@/lib/convert-quote-match-lines";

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

export type ConvertSuggestionSnapshot = {
  v: number;
  logicVersion: string;
  catalogFingerprint: string;
  rfqUpdatedAt: string;
  lines: ConvertSuggestionSnapshotLine[];
};

type RfqSnapshotCarrier = {
  updatedAt: Date;
  convertSuggestionSnapshot?: unknown;
  productSelections?: unknown;
  parsedSpecs?: unknown;
  subject?: string | null;
};

export function buildConvertSuggestionSnapshot(
  rfqUpdatedAt: Date,
  lines: QuoteFromRfqLine[]
): ConvertSuggestionSnapshot {
  return {
    v: CONVERT_SUGGESTION_SNAPSHOT_VERSION,
    logicVersion: CATALOG_MATCH_LOGIC_VERSION,
    catalogFingerprint: activeCatalogFingerprint(),
    rfqUpdatedAt: rfqUpdatedAt.toISOString(),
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
  return {
    v: CONVERT_SUGGESTION_SNAPSHOT_VERSION,
    logicVersion: logicVersion ?? "",
    catalogFingerprint: catalogFingerprint ?? "",
    rfqUpdatedAt: rfqUpdatedAt ?? "",
    lines,
  };
}

export function tryConvertLinesFromSuggestionSnapshot(
  rfq: RfqSnapshotCarrier
): QuoteFromRfqLine[] | null {
  const parsed = parseSnapshot(rfq.convertSuggestionSnapshot);
  if (!parsed) return null;
  if (
    parsed.rfqUpdatedAt &&
    parsed.rfqUpdatedAt !== rfq.updatedAt.toISOString()
  ) {
    return null;
  }
  if (
    parsed.catalogFingerprint &&
    parsed.catalogFingerprint !== activeCatalogFingerprint()
  ) {
    return null;
  }
  if (parsed.lines.length === 0) return null;
  return parsed.lines.map((line) => ({ ...line }));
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
  lines: QuoteFromRfqLine[]
): Promise<number> {
  const t0 = performance.now();
  if (convertSuggestionSnapshotIsCurrent(rfq)) {
    return performance.now() - t0;
  }
  if (lines.length === 0) return performance.now() - t0;
  try {
    const snapshot = buildConvertSuggestionSnapshot(rfq.updatedAt, lines);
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
  return persistRfqConvertSuggestionSnapshotIfNeeded(rfqId, rfq, lines);
}