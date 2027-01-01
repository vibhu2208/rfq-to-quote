import { LEAD_STAGES } from "@/lib/leads/constants";

/** Sum every stage bucket returned by the leads list counts API. */
export function sumLeadStageCounts(
  stageCounts: Record<string, number> | null | undefined
): number {
  if (!stageCounts) return 0;
  return LEAD_STAGES.reduce(
    (sum, stage) => sum + (stageCounts[stage] ?? 0),
    0
  );
}

/**
 * Preferred "All leads" total for the table process bar — matches stage tab math.
 * Falls back to the paginated list total when counts are not loaded yet.
 */
export function leadsWorkbenchTotalAllLabel(input: {
  stageCounts: Record<string, number> | null | undefined;
  listTotal: number;
  countsReady: boolean;
}): number {
  if (!input.countsReady) return input.listTotal;
  const fromStages = sumLeadStageCounts(input.stageCounts);
  return fromStages > 0 ? fromStages : input.listTotal;
}