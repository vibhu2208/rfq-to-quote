import { Prisma } from "@prisma/client";
import type { QuoteSqlTx } from "@/lib/quote-touch";

export type QuoteLineBulkRow = {
  id: string;
  productId: string | null;
  description: string;
  aliasName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  lineTotal: number;
  sortOrder: number;
  rfqLineId?: number | null;
  discountPercent?: number;
  customItem?: boolean;
  taxInclusive?: boolean;
  costPrice?: number | null;
  costVendorName?: string;
};

/** One round-trip UPDATE … FROM (VALUES …) for draft-sync line merges. */
export async function bulkUpdateQuoteLineItems(
  tx: QuoteSqlTx,
  rows: QuoteLineBulkRow[]
) {
  if (rows.length === 0) return;

  const values = Prisma.join(
    rows.map(
      (row) =>
        Prisma.sql`(
          ${row.id}::text,
          ${row.productId}::text,
          ${row.description}::text,
          ${row.aliasName}::text,
          ${row.qty}::numeric,
          ${row.unit}::text,
          ${row.unitPrice}::numeric,
          ${row.taxRate}::numeric,
          ${row.lineTotal}::numeric,
          ${row.sortOrder}::int,
          ${row.rfqLineId ?? null}::int,
          ${row.discountPercent ?? 0}::numeric,
          ${Boolean(row.customItem)}::boolean,
          ${row.costPrice ?? null}::numeric,
          ${row.costVendorName ?? ""}::text,
          ${Boolean(row.taxInclusive)}::boolean
        )`
    )
  );

  await tx.$executeRaw`
    UPDATE "QuoteLineItem" AS li
    SET
      "productId" = v.product_id,
      "description" = v.description,
      "aliasName" = v.alias_name,
      "qty" = v.qty,
      "unit" = v.unit,
      "unitPrice" = v.unit_price,
      "taxRate" = v.tax_rate,
      "lineTotal" = v.line_total,
      "sortOrder" = v.sort_order,
      "rfqLineId" = v.rfq_line_id,
      "discountPercent" = v.discount_percent,
      "customItem" = v.custom_item,
      "costPrice" = v.cost_price,
      "costVendorName" = v.cost_vendor_name,
      "taxInclusive" = v.tax_inclusive
    FROM (
      VALUES ${values}
    ) AS v(
      id,
      product_id,
      description,
      alias_name,
      qty,
      unit,
      unit_price,
      tax_rate,
      line_total,
      sort_order,
      rfq_line_id,
      discount_percent,
      custom_item,
      cost_price,
      cost_vendor_name, tax_inclusive
    )
    WHERE li.id = v.id
  `;
}