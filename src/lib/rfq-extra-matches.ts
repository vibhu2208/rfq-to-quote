/** Manual catalog picks stored per line (replace match / catalog search). */
export function isManualLineExtraMatch(match: { matchedTokens: string[] }): boolean {
  return (
    match.matchedTokens.includes("picked") || match.matchedTokens.includes("saved")
  );
}

/**
 * When a user clears their line selection, drop manual extras that only existed
 * for that pick and are not still returned as auto-suggestions.
 */
export function pruneManualExtrasAfterLineUnselect<T extends { product: { id: string }; matchedTokens: string[] }>(input: {
  lineNumber: number;
  productId: string;
  extrasByLine: Record<number, T[]>;
  suggestedProductIds: Set<string>;
}): Record<number, T[]> {
  const { lineNumber, productId, extrasByLine, suggestedProductIds } = input;
  const lineExtras = extrasByLine[lineNumber];
  if (!lineExtras?.length) return extrasByLine;

  const nextLine = lineExtras.filter((row) => {
    if (row.product.id !== productId) return true;
    if (!isManualLineExtraMatch(row)) return true;
    return suggestedProductIds.has(productId);
  });

  if (nextLine.length === lineExtras.length) return extrasByLine;

  const next = { ...extrasByLine };
  if (nextLine.length === 0) delete next[lineNumber];
  else next[lineNumber] = nextLine;
  return next;
}

/** Drop persisted line extras that are no longer selected and not in refreshed suggestions. */
export function filterPersistedLineExtras<T extends {
  lineNumber?: number;
  product: { id: string };
}>(input: {
  extras: T[];
  lineSelection: Record<string, string> | undefined | null;
  suggestedIdsByLine: Record<number, Set<string>>;
}): T[] {
  const selection = input.lineSelection ?? {};
  return input.extras.filter((extra) => {
    if (extra.lineNumber == null) return true;
    const lineKey = String(extra.lineNumber);
    const selectedId = selection[lineKey];
    if (selectedId === extra.product.id) return true;
    const suggested = input.suggestedIdsByLine[extra.lineNumber];
    return suggested?.has(extra.product.id) ?? false;
  });
}

export function combinedLineMatches<Product extends { id: string }>(input: {
  lineNumber: number;
  suggestions: Array<{ product: Product }>;
  extras: Array<{ product: Product }>;
}): Array<{ product: Product }> {
  const seen = new Set<string>();
  const out: Array<{ product: Product }> = [];
  for (const row of [...input.extras, ...input.suggestions]) {
    if (seen.has(row.product.id)) continue;
    seen.add(row.product.id);
    out.push(row);
  }
  return out;
}