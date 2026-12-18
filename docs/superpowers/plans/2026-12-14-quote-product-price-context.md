# Quote Product Price Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a catalog product is focused on a quote line, show a display-only dual table (vendor costs + client sell prices, up to 5 each) in the quote footer left of Totals, above Markup/Discount.

**Architecture:** Add `getProductPriceContext` in `product-price.ts` (clients from past quote sell prices; vendors primarily from past quote `costPrice`/`costVendorName` for that product, topped up from `VendorProductHistory` when needed). Expose via `GET /api/products/[id]/price-context`. Render with a small presentational component in the quote-builder footer, keyed by the last focused mapped line’s `productId`.

**Tech Stack:** Next.js App Router API routes, Prisma, React, TanStack Query (or fetch+state), Vitest, existing QuoteFlow Tailwind tokens.

## Global Constraints

- Display only — no click-to-apply sell or cost.
- Limit default **5** rows per side.
- Placement: footer **left of Totals**, **above** Markup / Discount / Freight.
- Follow last focused line with `productId`; empty hint when none.
- Do not commit unless the user explicitly asks (user rule overrides plan commit habits).
- Spec: `docs/superpowers/specs/2026-12-14-quote-product-price-context-design.md`.

## File map

| File | Responsibility |
|------|----------------|
| `src/lib/product-price.ts` | Types + pure row builders + `getProductPriceContext` |
| `src/lib/__tests__/product-price-context.test.ts` | Unit tests for builders / limit / dedupe |
| `src/app/api/products/[id]/price-context/route.ts` | Authenticated GET |
| `src/components/quote-product-price-context.tsx` | Presentational dual tables |
| `src/components/quote-builder.tsx` | Focus tracking + footer placement + fetch |

---

### Task 1: Pure helpers + lib loader for price context

**Files:**
- Modify: `src/lib/product-price.ts`
- Create: `src/lib/__tests__/product-price-context.test.ts`

**Interfaces:**
- Produces:
  - `export type ProductPriceContextVendorRow = { vendorId: string; vendorName: string; note?: string; unitPrice: number; at: string }`
  - `export type ProductPriceContextClientRow = { quoteId: string; quoteNumber: string; clientName: string; unitPrice: number; quotedAt: string }`
  - `export type ProductPriceContext = { productId: string; vendors: ProductPriceContextVendorRow[]; clients: ProductPriceContextClientRow[] }`
  - `export function buildClientPriceContextRows(lines: Array<{ quoteId: string; quoteNumber: string; clientName: string; unitPrice: number; quotedAt: string }>, limit: number): ProductPriceContextClientRow[]`
  - `export function buildVendorPriceContextRowsFromQuoteCosts(lines: Array<{ quoteId: string; vendorName: string; unitPrice: number; at: string }>, limit: number): ProductPriceContextVendorRow[]`
  - `export async function getProductPriceContext(productId: string, limit = 5): Promise<ProductPriceContext>`

- [ ] **Step 1: Write failing tests for builders**

Create `src/lib/__tests__/product-price-context.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  buildClientPriceContextRows,
  buildVendorPriceContextRowsFromQuoteCosts,
} from "@/lib/product-price";

describe("buildClientPriceContextRows", () => {
  it("dedupes by quoteId and respects limit newest-first order", () => {
    const rows = buildClientPriceContextRows(
      [
        {
          quoteId: "q1",
          quoteNumber: "Q-1",
          clientName: "A Co",
          unitPrice: 100,
          quotedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q1",
          quoteNumber: "Q-1",
          clientName: "A Co",
          unitPrice: 99,
          quotedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q2",
          quoteNumber: "Q-2",
          clientName: "B Co",
          unitPrice: 200,
          quotedAt: "2026-01-02T00:00:00.000Z",
        },
        {
          quoteId: "q3",
          quoteNumber: "Q-3",
          clientName: "C Co",
          unitPrice: 300,
          quotedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      2
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.quoteId).toBe("q1");
    expect(rows[0]?.unitPrice).toBe(100);
    expect(rows[1]?.quoteId).toBe("q2");
  });

  it("skips non-positive unit prices", () => {
    expect(
      buildClientPriceContextRows(
        [
          {
            quoteId: "q0",
            quoteNumber: "Q-0",
            clientName: "Z",
            unitPrice: 0,
            quotedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
        5
      )
    ).toEqual([]);
  });
});

describe("buildVendorPriceContextRowsFromQuoteCosts", () => {
  it("dedupes by quoteId, keeps vendor name and price, respects limit", () => {
    const rows = buildVendorPriceContextRowsFromQuoteCosts(
      [
        {
          quoteId: "q1",
          vendorName: "Vendor A",
          unitPrice: 50,
          at: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q1",
          vendorName: "Vendor A",
          unitPrice: 49,
          at: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q2",
          vendorName: "Vendor B",
          unitPrice: 60,
          at: "2026-01-02T00:00:00.000Z",
        },
      ],
      5
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      vendorId: "quote:q1",
      vendorName: "Vendor A",
      unitPrice: 50,
    });
    expect(rows[1]?.vendorName).toBe("Vendor B");
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `npx vitest run src/lib/__tests__/product-price-context.test.ts`

Expected: FAIL (exports missing).

- [ ] **Step 3: Implement types + builders + `getProductPriceContext`**

Append to `src/lib/product-price.ts` (keep existing exports):

```ts
export type ProductPriceContextVendorRow = {
  vendorId: string;
  vendorName: string;
  note?: string;
  unitPrice: number;
  at: string;
};

export type ProductPriceContextClientRow = {
  quoteId: string;
  quoteNumber: string;
  clientName: string;
  unitPrice: number;
  quotedAt: string;
};

export type ProductPriceContext = {
  productId: string;
  vendors: ProductPriceContextVendorRow[];
  clients: ProductPriceContextClientRow[];
};

export function buildClientPriceContextRows(
  lines: Array<{
    quoteId: string;
    quoteNumber: string;
    clientName: string;
    unitPrice: number;
    quotedAt: string;
  }>,
  limit: number
): ProductPriceContextClientRow[] {
  const out: ProductPriceContextClientRow[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!(line.unitPrice > 0)) continue;
    if (seen.has(line.quoteId)) continue;
    seen.add(line.quoteId);
    out.push({
      quoteId: line.quoteId,
      quoteNumber: line.quoteNumber,
      clientName: line.clientName.trim() || "Unknown client",
      unitPrice: line.unitPrice,
      quotedAt: line.quotedAt,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function buildVendorPriceContextRowsFromQuoteCosts(
  lines: Array<{
    quoteId: string;
    vendorName: string;
    unitPrice: number;
    at: string;
  }>,
  limit: number
): ProductPriceContextVendorRow[] {
  const out: ProductPriceContextVendorRow[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!(line.unitPrice > 0)) continue;
    if (seen.has(line.quoteId)) continue;
    seen.add(line.quoteId);
    out.push({
      vendorId: `quote:${line.quoteId}`,
      vendorName: line.vendorName.trim() || "Unknown vendor",
      unitPrice: line.unitPrice,
      at: line.at,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function getProductPriceContext(
  productId: string,
  limit = 5
): Promise<ProductPriceContext> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, code: true, name: true, sourceProductId: true },
  });
  if (!product) throw new Error("Product not found");

  const capped = Math.min(Math.max(1, Math.floor(limit) || 5), 20);

  const sellLines = await prisma.quoteLineItem.findMany({
    where: { productId, unitPrice: { gt: 0 } },
    orderBy: [{ quote: { updatedAt: "desc" } }, { sortOrder: "asc" }],
    take: 40,
    select: {
      unitPrice: true,
      quote: {
        select: {
          id: true,
          quoteNumber: true,
          buyerCompany: true,
          buyerName: true,
          updatedAt: true,
          createdAt: true,
        },
      },
    },
  });

  const clients = buildClientPriceContextRows(
    sellLines.map((line) => ({
      quoteId: line.quote.id,
      quoteNumber: line.quote.quoteNumber,
      clientName:
        line.quote.buyerCompany.trim() ||
        line.quote.buyerName.trim() ||
        "Unknown client",
      unitPrice: decimalToNumber(line.unitPrice),
      quotedAt: (line.quote.updatedAt || line.quote.createdAt).toISOString(),
    })),
    capped
  );

  const costLines = await prisma.quoteLineItem.findMany({
    where: { productId, costPrice: { gt: 0 } },
    orderBy: [{ quote: { updatedAt: "desc" } }, { sortOrder: "asc" }],
    take: 40,
    select: {
      costPrice: true,
      costVendorName: true,
      quote: {
        select: { id: true, updatedAt: true, createdAt: true },
      },
    },
  });

  let vendors = buildVendorPriceContextRowsFromQuoteCosts(
    costLines.map((line) => ({
      quoteId: line.quote.id,
      vendorName: line.costVendorName,
      unitPrice: decimalToNumber(line.costPrice),
      at: (line.quote.updatedAt || line.quote.createdAt).toISOString(),
    })),
    capped
  );

  if (vendors.length < capped) {
    const { normalizeProductKey, isSpecificProductKey } = await import(
      "@/lib/product-key"
    );
    const key = normalizeProductKey({
      subject: product.name,
      parsedSpecs: { description: product.name, code: product.code },
    });
    const keys = [key, product.code, product.sourceProductId || ""]
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k && isSpecificProductKey(k));

    if (keys.length > 0) {
      const history = await prisma.vendorProductHistory.findMany({
        where: { productKey: { in: keys } },
        orderBy: { lastQuotedAt: "desc" },
        take: capped * 2,
        select: {
          vendorId: true,
          lastPrice: true,
          lastQuotedAt: true,
          productKey: true,
          vendor: { select: { id: true, name: true } },
        },
      });
      const seenVendor = new Set(vendors.map((v) => v.vendorId));
      for (const row of history) {
        if (vendors.length >= capped) break;
        if (seenVendor.has(row.vendorId)) continue;
        const price = decimalToNumber(row.lastPrice);
        if (!(price > 0)) continue;
        seenVendor.add(row.vendorId);
        vendors.push({
          vendorId: row.vendorId,
          vendorName: row.vendor.name.trim() || "Unknown vendor",
          note: row.productKey,
          unitPrice: price,
          at: row.lastQuotedAt.toISOString(),
        });
      }
    }
  }

  return { productId: product.id, vendors, clients };
}
```

Also refactor `getProductPriceHistory` client loop to call `buildClientPriceContextRows` if convenient (optional; do not break its return shape).

- [ ] **Step 4: Run tests — expect PASS**

Run: `npx vitest run src/lib/__tests__/product-price-context.test.ts`

Expected: PASS

---

### Task 2: API route

**Files:**
- Create: `src/app/api/products/[id]/price-context/route.ts`

**Interfaces:**
- Consumes: `requireSession`, `getProductPriceContext`
- Produces: `GET` → JSON `ProductPriceContext` or `{ error }`

- [ ] **Step 1: Add route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getProductPriceContext } from "@/lib/product-price";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await params;
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") || "5");
  const limit = Number.isFinite(limitRaw) ? limitRaw : 5;

  try {
    const data = await getProductPriceContext(id, limit);
    return NextResponse.json(data);
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Could not load price context";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
```

- [ ] **Step 2: Sanity-check**

Confirm file path matches App Router convention and mirrors `last-price/route.ts` auth pattern.

---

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

### Task 4: Wire into quote-builder footer

**Files:**
- Modify: `src/components/quote-builder.tsx`

**Interfaces:**
- Consumes: `QuoteProductPriceContext`, `GET /api/products/[id]/price-context?limit=5`
- Produces: focus `productId` drives footer panel

- [ ] **Step 1: Track focused mapped product**

Near other UI state:

```ts
const [priceContextProductId, setPriceContextProductId] = useState<string | null>(
  null
);
```

In `pickProduct`, after patch:

```ts
setPriceContextProductId(p.id);
```

In `openMappedProductDetail`, after validating line:

```ts
setPriceContextProductId(line.productId);
```

On line row container (`<tr>` or first cell wrapper), add:

```ts
onFocusCapture={() => {
  if (line.productId) setPriceContextProductId(line.productId);
}}
```

- [ ] **Step 2: Fetch context with useQuery**

```ts
const priceContextQuery = useQuery({
  queryKey: ["product-price-context", priceContextProductId],
  enabled: Boolean(priceContextProductId),
  queryFn: async () => {
    const res = await fetch(
      `/api/products/${priceContextProductId}/price-context?limit=5`
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof body.error === "string" ? body.error : "Could not load price history"
      );
    }
    return body as import("@/lib/product-price").ProductPriceContext;
  },
});
```

- [ ] **Step 3: Place component above markup controls**

Find the footer block:

```tsx
<div className="flex flex-wrap items-end justify-between gap-3 border-t border-light-green/20 px-3 py-2">
  <div className="flex flex-wrap items-end gap-2">
```

Change the left column wrapper to stack vertically:

```tsx
<div className="flex min-w-0 flex-1 flex-col gap-2">
  <QuoteProductPriceContext
    productId={priceContextProductId}
    loading={priceContextQuery.isFetching}
    data={priceContextQuery.data ?? null}
    error={
      priceContextQuery.error instanceof Error
        ? priceContextQuery.error.message
        : null
    }
  />
  <div className="flex flex-wrap items-end gap-2">
    {/* existing Markup / Discount / Freight / … unchanged */}
  </div>
</div>
```

Keep the Totals `<div className="min-w-[18rem] …">` as the right sibling.

Import:

```ts
import { QuoteProductPriceContext } from "@/components/quote-product-price-context";
```

- [ ] **Step 4: Manual verification**

With `npm run dev`:

1. Open a quote, pick a catalog product → left footer shows tables (or empty states).
2. Focus another mapped line → panel updates.
3. Focus custom/unmapped line without clearing previous is OK if last mapped id remains; focusing a mapped line again updates. Prefer: if focused line has no `productId`, keep showing last mapped product (per spec “last focused line that has productId”).
4. Confirm Totals still on the right; Markup still below the new panel.
5. Confirm no click applies prices.

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Dual vendor/client tables, limit 5 | 1, 3 |
| Display only | 3, 4 |
| Footer left of Totals, above markup/discount | 4 |
| Last focused mapped product | 4 |
| Empty / loading states | 3 |
| `GET /api/products/[id]/price-context` | 2 |
| Clients from quote history | 1 |
| Vendors from costs (+ history top-up) | 1 |
| Tests for aggregation | 1 |

## Self-review

- No TBD/placeholder steps.
- Types consistent across tasks (`ProductPriceContext*`).
- Vendor source clarified: quote costs first, `VendorProductHistory` fill — matches “best available” in spec.
