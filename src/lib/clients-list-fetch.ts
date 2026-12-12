/** Mirrors /clients page fetch guard: only the latest request may apply results / clear loading. */
export function clientsListLoadSettles(requestId: number, currentId: number): boolean {
  return requestId === currentId;
}