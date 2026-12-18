/** Optimistically adjust per-stage totals when a lead moves between stages. */
export function shiftLeadStageCounts(
  stageCounts: Record<string, number>,
  fromStage: string | null | undefined,
  toStage: string | null | undefined
): Record<string, number> {
  if (!toStage || fromStage === toStage) {
    return stageCounts;
  }
  const next = { ...stageCounts };
  if (fromStage) {
    const prev = next[fromStage] ?? 0;
    next[fromStage] = Math.max(0, prev - 1);
  }
  next[toStage] = (next[toStage] ?? 0) + 1;
  return next;
}