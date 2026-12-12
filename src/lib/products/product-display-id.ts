/** Human-readable product identifier for list/detail UI (not the Prisma row id). */
export type ProductDisplayIdSource = {
  sourceProductId?: string | null;
  code?: string | null;
  id?: string;
};

/** Excel/source id or catalog code; null when neither is set (e.g. detail subtitle). */
export function productHumanDisplayId(
  product: ProductDisplayIdSource
): string | null {
  const source = String(product.sourceProductId ?? "").trim();
  if (source) return source;
  const code = String(product.code ?? "").trim();
  if (code) return code;
  return null;
}

/**
 * Same precedence as the /products table “Product ID” column: Excel/source id, then catalog code.
 * Falls back to the database id only when neither is set, or “—” when nothing is available.
 */
export function productDisplayId(product: ProductDisplayIdSource): string {
  const human = productHumanDisplayId(product);
  if (human) return human;
  const id = String(product.id ?? "").trim();
  if (id) return id;
  return "—";
}