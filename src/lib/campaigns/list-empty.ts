export function campaignsListFiltersActive(q: string, status: string): boolean {
  return Boolean(q.trim()) || status !== "ALL";
}

export function campaignsListEmptyStateMessage(filtersActive: boolean): string {
  return filtersActive ? "No matching campaigns" : "No campaigns yet";
}