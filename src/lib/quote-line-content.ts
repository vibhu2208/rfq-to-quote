/** True when a quote line has a product/alias name or a description worth persisting or showing. */
export function quoteLineHasContent(line: {
  aliasName?: string | null;
  description?: string | null;
}): boolean {
  return Boolean(line.aliasName?.trim() || line.description?.trim());
}

export function filterPlaceholderQuoteLines<
  T extends { aliasName?: string | null; description?: string | null },
>(lines: T[]): T[] {
  return lines.filter(quoteLineHasContent);
}