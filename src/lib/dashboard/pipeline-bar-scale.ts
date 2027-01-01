/** Bar width (0–100) scaled linearly to the largest pipeline stage count. */
export function dashboardPipelineBarWidthPercent(count: number, max: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const ceiling = Math.max(max, count, 1);
  return Math.min(100, (count / ceiling) * 100);
}