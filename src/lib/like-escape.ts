/** Escape `%`, `_`, and `\` for safe use in SQL LIKE / ILIKE patterns (PostgreSQL default escape is `\`). */
export function escapeLikePattern(input: string): string {
  return input.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/** Wrap a user search term as a substring ILIKE pattern with metacharacters escaped. */
export function ilikeSubstringPattern(q: string): string {
  return `%${escapeLikePattern(q)}%`;
}