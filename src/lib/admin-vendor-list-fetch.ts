/** Mirrors /admin/vendors "By vendor" list search: only the latest request may apply results. */
export function vendorMappingListLoadSettles(
  requestId: number,
  currentId: number
): boolean {
  return requestId === currentId;
}

/** Escape closes Assign category unless a save is in flight. */
export function assignCategoryModalEscapeActive(
  assignOpen: boolean,
  assignSaving: boolean
): boolean {
  return assignOpen && !assignSaving;
}