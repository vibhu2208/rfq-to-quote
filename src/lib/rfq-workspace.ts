import {
  catalogBindingLooksMismatched,
  MIN_AUTO_BIND_SCORE,
  shouldAutoBindCatalogMatch,
} from "@/lib/product-match";
import type { RfqRequirementItem } from "@/lib/rfq-items";

/** Structural match used by the workspace. Page and catalog types both satisfy it. */
type WorkspaceMatch = {
  score: number;
  product: {
    id: string;
    name: string;
    description?: string;
    code?: string;
  };
};

function productCodeForTiebreak(match: WorkspaceMatch): string {
  const code = match.product.code?.trim();
  return code || match.product.id;
}

export type CatalogStockLookup = (productId: string) => number | undefined;

function workspaceBindingProductText(match: WorkspaceMatch): string {
  return [match.product.name, match.product.description || ""].join(" ");
}

function workspaceBindingSpecMismatch(
  match: WorkspaceMatch,
  requirementText: string
): boolean {
  return catalogBindingLooksMismatched(requirementText, workspaceBindingProductText(match));
}

function workspaceSpecCompatible(
  match: WorkspaceMatch,
  requirementText: string
): boolean {
  if (!shouldAutoBindCatalogMatch(bindable(match), requirementText)) return false;
  return !workspaceBindingSpecMismatch(match, requirementText);
}

function workspaceAutoBindable(
  match: WorkspaceMatch,
  requirementText: string,
  stockLookup?: CatalogStockLookup
): boolean {
  if (!workspaceSpecCompatible(match, requirementText)) return false;
  if (stockLookup) {
    const onHand = stockLookup(match.product.id);
  // Block only confirmed zero stock; unknown stock must not block deterministic scoring.
    if (onHand != null && onHand <= 0) return false;
  }
  return true;
}

/** First score-ordered match eligible for automatic binding (in-stock when lookup provided). */
export function firstWorkspaceAutoBindMatch<T extends WorkspaceMatch>(
  matches: T[],
  requirementText: string,
  stockLookup?: CatalogStockLookup
): T | undefined {
  const sorted = sortMatchesByScore(matches, stockLookup);
  const eligible = sorted.filter(
    (match) =>
      match.score >= MIN_AUTO_BIND_SCORE &&
      workspaceSpecCompatible(match, requirementText)
  );
  if (eligible.length === 0) return undefined;
  const best = eligible[0];

  if (!stockLookup) return best;

  const topScore = best.score;
  const nearTieBand = Math.max(1, topScore * STOCK_NEAR_TIE_RATIO);
  const nearTie = eligible.filter((m) => topScore - m.score <= nearTieBand);

  if (nearTie.length <= 1) {
    const qty = stockLookup(best.product.id);
    if (qty != null && qty <= 0) return undefined;
    return best;
  }

  const stockedNearTie = nearTie.find((m) => {
    const qty = stockLookup(m.product.id);
    return qty != null && qty > 0;
  });
  if (stockedNearTie) return stockedNearTie;

  const bestQty = stockLookup(best.product.id);
  if (bestQty != null && bestQty <= 0) return undefined;
  return best;
}

function bindable(match: WorkspaceMatch) {
  return {
    score: match.score,
    product: {
      id: match.product.id,
      code: match.product.id,
      name: match.product.name,
      description: match.product.description || "",
      unit: "pcs",
      offerPrice: 0,
      lastPrice: null,
      taxRate: 18,
    },
  };
}

/** Bulk-accept only matches at least this strong, and only when specs agree. */
export const HIGH_CONFIDENCE_MATCH_SCORE = 45;

export const MATCH_SCORE_TITLE =
  "Catalog match score: weighted overlap of brand, type, and specs. Higher is a closer match. This is not the AI parse confidence in the header. Scores can pass 100 when several signals overlap.";

/** Stock may reorder suggestions only when scores are within this ratio of the stronger match. */
export const STOCK_NEAR_TIE_RATIO = 0.03;

export function requirementMatchText(item: {
  brand?: string | null;
  description?: string | null;
  model?: string | null;
  code?: string | null;
}): string {
  return [item.brand, item.description, item.model, item.code].filter(Boolean).join(" ");
}

export function isHighConfidenceCatalogMatch(
  match: WorkspaceMatch | null | undefined,
  requirementText: string,
  stockLookup?: CatalogStockLookup
): boolean {
  if (!match || match.score < HIGH_CONFIDENCE_MATCH_SCORE) return false;
  return workspaceAutoBindable(match, requirementText, stockLookup);
}

/** Strong match for UI labels — spec-compatible score, without requiring stock on hand. */
export function isStrongCatalogSuggestion(
  match: WorkspaceMatch | null | undefined,
  requirementText: string
): boolean {
  if (!match || match.score < HIGH_CONFIDENCE_MATCH_SCORE) return false;
  return workspaceSpecCompatible(match, requirementText);
}

export type WorkspaceLineSelectionKind = "saved" | "suggested" | "unmapped";

export function workspaceLineSelectionKind(input: {
  lineNumber: number;
  requirementText: string;
  matches: WorkspaceMatch[];
  lineSelection: Record<number, string>;
  selectionSource: Record<number, string | undefined>;
}): WorkspaceLineSelectionKind {
  const selected = input.lineSelection[input.lineNumber];
  if (selected) {
    return input.selectionSource[input.lineNumber] === "auto" ? "suggested" : "saved";
  }
  const top = sortMatchesByScore(input.matches)[0];
  if (top && isStrongCatalogSuggestion(top, input.requirementText)) {
    return "suggested";
  }
  return "unmapped";
}

export function workspaceSelectionCounts(input: {
  items: Array<{
    lineNumber: number;
    requirementText: string;
    matches: WorkspaceMatch[];
  }>;
  lineSelection: Record<number, string>;
  selectionSource: Record<number, string | undefined>;
}): { saved: number; suggested: number; unmapped: number } {
  let saved = 0;
  let suggested = 0;
  let unmapped = 0;
  for (const item of input.items) {
    const kind = workspaceLineSelectionKind({
      lineNumber: item.lineNumber,
      requirementText: item.requirementText,
      matches: item.matches,
      lineSelection: input.lineSelection,
      selectionSource: input.selectionSource,
    });
    if (kind === "saved") saved += 1;
    else if (kind === "suggested") suggested += 1;
    else unmapped += 1;
  }
  return { saved, suggested, unmapped };
}

export function compareMatchesByScore<T extends WorkspaceMatch>(
  a: T,
  b: T,
  stockLookup?: CatalogStockLookup
): number {
  const scoreDiff = b.score - a.score;
  if (scoreDiff !== 0) {
    const top = Math.max(a.score, b.score);
    if (top > 0 && Math.abs(scoreDiff) / top > STOCK_NEAR_TIE_RATIO) return scoreDiff;
  }
  if (stockLookup) {
    const aQty = stockLookup(a.product.id);
    const bQty = stockLookup(b.product.id);
    const aIn = aQty != null && aQty > 0 ? 1 : 0;
    const bIn = bQty != null && bQty > 0 ? 1 : 0;
    if (bIn !== aIn) return bIn - aIn;
  }
  if (scoreDiff !== 0) return scoreDiff;
  return productCodeForTiebreak(a).localeCompare(productCodeForTiebreak(b));
}

export function sortMatchesByScore<T extends WorkspaceMatch>(
  matches: T[],
  stockLookup?: CatalogStockLookup
): T[] {
  return [...matches].sort((a, b) => compareMatchesByScore(a, b, stockLookup));
}

/** Score order with the bound/auto pick first; ties prefer in-stock rows. */
export function sortMatchesForWorkspace<T extends WorkspaceMatch>(
  matches: T[],
  requirementText: string,
  options?: {
    selectedId?: string;
    stockLookup?: CatalogStockLookup;
  }
): T[] {
  const sorted = [...matches].sort((a, b) => {
    const aMismatch = workspaceBindingSpecMismatch(a, requirementText);
    const bMismatch = workspaceBindingSpecMismatch(b, requirementText);
    if (aMismatch !== bMismatch) return aMismatch ? 1 : -1;
    return compareMatchesByScore(a, b, options?.stockLookup);
  });
  const leadId = options?.selectedId;
  if (!leadId) return sorted;
  const idx = sorted.findIndex((match) => match.product.id === leadId);
  if (idx <= 0) return sorted;
  return [sorted[idx], ...sorted.filter((_, i) => i !== idx)];
}

/** Top suggestions in score order, plus the selected product if it would otherwise be hidden. */
export function visibleSuggestions<T extends WorkspaceMatch>(
  matches: T[],
  selectedId: string | undefined,
  limit = 4
): T[] {
  const top = matches.slice(0, limit);
  if (!selectedId || top.some((match) => match.product.id === selectedId)) return top;
  const selected = matches.find((match) => match.product.id === selectedId);
  return selected ? [...top, selected] : top;
}

type LineMatches<T extends WorkspaceMatch = WorkspaceMatch> = {
  lineNumber: number;
  requirementText: string;
  matches: T[];
};

/**
 * After suggestions settle, drop a selection the user can no longer see.
 * A choice the user made is pinned back into the list. An automatic pick
 * that disappeared is replaced by the new top compatible match, or cleared.
 */
export function reconcileSettledLineSelection<T extends WorkspaceMatch>(input: {
  previousSelection: Record<number, string>;
  previousItems: Array<{ lineNumber: number; matches: T[] }>;
  nextItems: Array<LineMatches<T>>;
  extraIdsByLine: Record<number, string[]>;
  touchedLines: number[];
  /** Lines that must keep their selection even when suggestions change. */
  confirmedLines?: Set<number>;
  stockLookup?: CatalogStockLookup;
}): {
  lineSelection: Record<number, string>;
  pinFromPrevious: Array<{ lineNumber: number; match: T }>;
} {
  const touched = new Set(input.touchedLines);
  const confirmed = input.confirmedLines ?? new Set<number>();
  const previousByLine = new Map(input.previousItems.map((item) => [item.lineNumber, item]));
  const lineSelection: Record<number, string> = {};
  const pinFromPrevious: Array<{ lineNumber: number; match: T }> = [];

  for (const item of input.nextItems) {
    const selected = input.previousSelection[item.lineNumber];
    const extraIds = new Set(input.extraIdsByLine[item.lineNumber] || []);
    const visible = new Set([
      ...item.matches.map((match) => match.product.id),
      ...extraIds,
    ]);

    if (selected && (confirmed.has(item.lineNumber) || touched.has(item.lineNumber))) {
      if (!visible.has(selected)) {
        const previous = previousByLine
          .get(item.lineNumber)
          ?.matches.find((match) => match.product.id === selected);
        if (previous) {
          pinFromPrevious.push({ lineNumber: item.lineNumber, match: previous });
        }
      }
      lineSelection[item.lineNumber] = selected;
      continue;
    }

    if (selected && visible.has(selected)) {
      if (!extraIds.has(selected)) {
        const match = item.matches.find((row) => row.product.id === selected);
        // Stock may pick among near-ties for a new auto-bind only; never clear an existing pick when stock arrives.
        if (match && !workspaceSpecCompatible(match, item.requirementText)) {
          continue;
        }
      }
      lineSelection[item.lineNumber] = selected;
      continue;
    }

    if (selected && touched.has(item.lineNumber)) {
      const previous = previousByLine
        .get(item.lineNumber)
        ?.matches.find((match) => match.product.id === selected);
      if (previous) {
        pinFromPrevious.push({ lineNumber: item.lineNumber, match: previous });
        lineSelection[item.lineNumber] = selected;
        continue;
      }
    }

    if (!touched.has(item.lineNumber)) {
      const top = firstWorkspaceAutoBindMatch(
        item.matches,
        item.requirementText,
        input.stockLookup
      );
      if (top) {
        lineSelection[item.lineNumber] = top.product.id;
      }
    }
  }

  return { lineSelection, pinFromPrevious };
}

/**
 * Restore saved selections that are still on screen. A saved id that is not
 * in the settled suggestions is not kept as a hidden quote binding.
 */
export function restoreVisibleLineSelection<T extends WorkspaceMatch>(input: {
  saved: Record<number, string> | null;
  items: Array<LineMatches<T>>;
  extraIdsByLine: Record<number, string[]>;
  /** When nothing was saved, auto-pick a compatible top match. */
  autoWhenEmpty: boolean;
  /** Lines that must keep their saved product id (even if hidden from suggestions). */
  confirmedLines?: Set<number>;
  /** Lines the user explicitly cleared — do not auto-bind on reload. */
  clearedLines?: Set<number>;
  stockLookup?: CatalogStockLookup;
}): Record<number, string> {
  const lineSelection: Record<number, string> = {};
  const saved = input.saved || {};
  const confirmed = input.confirmedLines ?? new Set<number>();
  const dropped: number[] = [];

  for (const item of input.items) {
    const selected = saved[item.lineNumber];
    const extraIds = new Set(input.extraIdsByLine[item.lineNumber] || []);
    const visible =
      !selected ||
      extraIds.has(selected) ||
      item.matches.some((match) => match.product.id === selected);

    if (selected && confirmed.has(item.lineNumber)) {
      lineSelection[item.lineNumber] = selected;
      continue;
    }

    if (selected && visible) {
      if (!extraIds.has(selected)) {
        const match = item.matches.find((row) => row.product.id === selected);
        // Stock may pick among near-ties for a new auto-bind only; never clear an existing pick when stock arrives.
        if (match && !workspaceSpecCompatible(match, item.requirementText)) {
          dropped.push(item.lineNumber);
          continue;
        }
      }
      lineSelection[item.lineNumber] = selected;
    } else if (selected) {
      dropped.push(item.lineNumber);
    }
  }

  const fill = input.autoWhenEmpty || dropped.length > 0;
  if (!fill) return lineSelection;

  const cleared = input.clearedLines ?? new Set<number>();
  for (const item of input.items) {
    if (lineSelection[item.lineNumber]) continue;
    if (confirmed.has(item.lineNumber)) continue;
    if (cleared.has(item.lineNumber)) continue;
    if (!input.autoWhenEmpty && !dropped.includes(item.lineNumber)) continue;
    const top = firstWorkspaceAutoBindMatch(
      item.matches,
      item.requirementText,
      input.stockLookup
    );
    if (top) {
      lineSelection[item.lineNumber] = top.product.id;
    }
  }

  return lineSelection;
}

export type StrongMatchPreviewRow = {
  lineNumber: number;
  requirementText: string;
  productId: string;
  productName: string;
  score: number;
};

export function previewStrongMatchesForAccept<T extends WorkspaceMatch>(
  items: Array<LineMatches<T>>,
  current: Record<number, string>
): StrongMatchPreviewRow[] {
  const rows: StrongMatchPreviewRow[] = [];

  for (const item of items) {
    const currentId = current[item.lineNumber];
    const visible = item.matches.some((match) => match.product.id === currentId);
    if (currentId && visible) continue;

    const best = sortMatchesByScore(item.matches).find((match) =>
      isHighConfidenceCatalogMatch(match, item.requirementText)
    );
    if (!best) continue;
    rows.push({
      lineNumber: item.lineNumber,
      requirementText: item.requirementText,
      productId: best.product.id,
      productName: best.product.name,
      score: best.score,
    });
  }

  return rows;
}

export function acceptHighConfidenceSelections<T extends WorkspaceMatch>(
  items: Array<LineMatches<T>>,
  current: Record<number, string>,
  stockLookup?: CatalogStockLookup
): { next: Record<number, string>; acceptedLines: number[] } {
  const next = { ...current };
  const acceptedLines: number[] = [];

  for (const item of items) {
    const currentId = next[item.lineNumber];
    const visible = item.matches.some((match) => match.product.id === currentId);
    if (currentId && visible) continue;

    const best = sortMatchesByScore(item.matches).find((match) =>
      isHighConfidenceCatalogMatch(match, item.requirementText, stockLookup)
    );
    if (!best) continue;
    next[item.lineNumber] = best.product.id;
    acceptedLines.push(item.lineNumber);
  }

  return { next, acceptedLines };
}

/** RFQ requirement lines that are missing from the products panel list. */
export function rfqRequirementsMissingFromProductPanel(
  parsed: Array<{ lineNumber: number }>,
  productPanel: Array<{ lineNumber: number }>
): number[] {
  const panelIds = new Set(productPanel.map((row) => row.lineNumber));
  return parsed.filter((row) => !panelIds.has(row.lineNumber)).map((row) => row.lineNumber);
}

export function mergeAddedRequirementLines<T extends { lineNumber: number; matches: WorkspaceMatch[] }>(
  items: T[],
  requirements: RfqRequirementItem[],
  added: RfqRequirementItem[]
): { items: T[]; requirements: RfqRequirementItem[] } {
  const nextItems = [...items];
  const nextReqs = [...requirements];
  const itemIds = new Set(nextItems.map((item) => item.lineNumber));
  const reqIds = new Set(nextReqs.map((item) => item.lineNumber));

  for (const line of added) {
    if (!reqIds.has(line.lineNumber)) {
      nextReqs.push(line);
      reqIds.add(line.lineNumber);
    }
    if (!itemIds.has(line.lineNumber)) {
      nextItems.push({
        lineNumber: line.lineNumber,
        requirement: line,
        keywords: [],
        matches: [],
      } as unknown as T);
      itemIds.add(line.lineNumber);
    }
  }

  nextItems.sort((a, b) => a.lineNumber - b.lineNumber);
  nextReqs.sort((a, b) => a.lineNumber - b.lineNumber);
  return { items: nextItems, requirements: nextReqs };
}

const COMMERCIAL_ASK = [
  /\bgst\b|gstin|tax invoice/i,
  /deliver|dispatch|lead time|shipping/i,
  /warrant/i,
  /payment|credit period|advance/i,
];

/** Short commercial lines (GST, delivery, warranty, payment) from the source email. */
export function extractCommercialAsks(text: string): string[] {
  const asks: string[] = [];
  for (const raw of String(text || "").split(/\n+/)) {
    const line = raw.trim();
    if (line.length < 6 || line.length > 240) continue;
    if (!COMMERCIAL_ASK.some((pattern) => pattern.test(line))) continue;
    if (!asks.includes(line)) asks.push(line);
    if (asks.length >= 6) break;
  }
  return asks;
}
