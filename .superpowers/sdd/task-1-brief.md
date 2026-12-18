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

