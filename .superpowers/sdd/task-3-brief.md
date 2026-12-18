### Task 3: Presentational component

**Files:**
- Create: `src/components/quote-product-price-context.tsx`

**Interfaces:**
- Consumes: `ProductPriceContext` shape (or loading/empty props)
- Produces: dual-table UI, display only

- [ ] **Step 1: Implement component**

```tsx
"use client";

import { formatMoney } from "@/lib/tax";
import type { ProductPriceContext } from "@/lib/product-price";

type Props = {
  productId: string | null;
  loading?: boolean;
  data?: ProductPriceContext | null;
  error?: string | null;
};

export function QuoteProductPriceContext({
  productId,
  loading,
  data,
  error,
}: Props) {
  if (!productId) {
    return (
      <p className="text-[11px] text-mid-green">
        Select a catalog product to see vendor and client price history.
      </p>
    );
  }

  if (loading) {
    return (
      <p className="text-[11px] text-mid-green">Loading price history…</p>
    );
  }

  if (error) {
    return <p className="text-[11px] text-red-700">{error}</p>;
  }

  const vendors = data?.vendors ?? [];
  const clients = data?.clients ?? [];

  return (
    <div className="grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
      <PriceTable
        title="Vendor"
        priceHeader="Purchase price w/o tax"
        empty="No vendor history"
        rows={vendors.map((row) => ({
          key: `${row.vendorId}-${row.at}`,
          name: row.note ? `${row.vendorName} (${row.note})` : row.vendorName,
          price: row.unitPrice,
        }))}
      />
      <PriceTable
        title="Client"
        priceHeader="Sale price w/o tax"
        empty="No client history"
        rows={clients.map((row) => ({
          key: row.quoteId,
          name: row.clientName,
          price: row.unitPrice,
        }))}
      />
    </div>
  );
}

function PriceTable({
  title,
  priceHeader,
  empty,
  rows,
}: {
  title: string;
  priceHeader: string;
  empty: string;
  rows: Array<{ key: string; name: string; price: number }>;
}) {
  return (
    <div className="overflow-hidden rounded-md border border-light-green/25 bg-white">
      <table className="w-full table-fixed border-collapse text-left text-[11px]">
        <thead className="bg-dark-secondary/[0.06] text-[10px] uppercase tracking-wide text-mid-green">
          <tr>
            <th className="px-2 py-1 font-medium">{title}</th>
            <th className="w-[5.5rem] px-2 py-1 text-right font-medium">
              {priceHeader}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-2 py-2 text-mid-green">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key} className="border-t border-light-green/15">
                <td className="truncate px-2 py-1 text-dark-primary" title={row.name}>
                  {row.name}
                </td>
                <td className="px-2 py-1 text-right tabular-nums text-dark-primary">
                  {formatMoney(row.price)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: Confirm no click handlers / buttons that mutate prices**

---

