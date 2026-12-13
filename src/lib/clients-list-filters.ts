/** Whether a client list `type` query param should apply as a filter. */
export function clientTypeFilterApplies(
  typeParam: string,
  knownTypeNames: readonly string[]
): boolean {
  const t = typeParam.trim();
  if (!t) return false;
  return knownTypeNames.includes(t);
}

/** Normalize UI / URL client type filter once known types are loaded. */
export function normalizeClientListTypeFilter(
  typeParam: string,
  knownTypeNames: readonly string[]
): string {
  const t = typeParam.trim();
  if (!t) return "";
  if (!knownTypeNames.length) return t;
  return clientTypeFilterApplies(t, knownTypeNames) ? t : "";
}

export function clientListTypeFilterIsActive(
  typeParam: string,
  knownTypeNames: readonly string[]
): boolean {
  return Boolean(normalizeClientListTypeFilter(typeParam, knownTypeNames));
}