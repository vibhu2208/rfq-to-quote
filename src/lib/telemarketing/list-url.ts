export function telemarketingListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/telemarketing?${qs}` : "/telemarketing";
}

export function shouldResetTelemarketingPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}