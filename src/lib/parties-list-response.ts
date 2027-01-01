export function paginatedPartiesListTypeNames(
  typeRows: Array<{ clientTypeName: string | null }>
): string[] {
  return typeRows
    .map((row) => row.clientTypeName)
    .filter((name): name is string => Boolean(name && name.trim()));
}

/** Paginated list JSON — `types` only when the client sent includeTypes=1. */
export function paginatedPartiesListJson(input: {
  includeTypes: boolean;
  items: unknown[];
  total: number;
  page: number;
  pageSize: number;
  typeRows: Array<{ clientTypeName: string | null }>;
}): {
  items: unknown[];
  total: number;
  page: number;
  pageSize: number;
  types?: string[];
} {
  const payload = {
    items: input.items,
    total: input.total,
    page: input.page,
    pageSize: input.pageSize,
  };
  if (!input.includeTypes) return payload;
  return {
    ...payload,
    types: paginatedPartiesListTypeNames(input.typeRows),
  };
}