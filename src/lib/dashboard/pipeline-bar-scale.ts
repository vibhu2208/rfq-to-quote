/**
 * Monotonic bar width (0–100) for dashboard pipeline charts when counts span
 * large ranges. Square-root scaling keeps small non-zero counts visually distinct.
 */
export function dashboardPipelineBarWidthPercent(count: number, max: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const ceiling = Math.max(max, count, 1);
  const ratio = Math.sqrt(count) / Math.sqrt(ceiling);
  return Math.min(100, ratio * 100);
}