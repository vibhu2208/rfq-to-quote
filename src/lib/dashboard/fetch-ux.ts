/** True when revisiting /dashboard can paint stale numbers while revalidating. */
export function dashboardFetchUsesSilentRevalidate(
  hasWarmCache: boolean,
  hasServerInitial = false
): boolean {
  return hasWarmCache || hasServerInitial;
}

/** Dim the dashboard chrome while a background refresh runs with rows on screen. */
export function dashboardViewIsBusy(
  fetching: boolean,
  hasData: boolean
): boolean {
  return fetching && hasData;
}

/** Cold load with no cache — show the full page skeleton. */
export function dashboardShowsFullSkeleton(
  fetching: boolean,
  hasData: boolean
): boolean {
  return fetching && !hasData;
}