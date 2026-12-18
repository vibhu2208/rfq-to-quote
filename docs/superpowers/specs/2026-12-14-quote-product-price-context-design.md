# Quote product price context (vendor + client)

**Date:** 2026-12-14  
**Status:** Approved (Approach A)

## Goal

When a catalog product is selected on a quote line, show a **display-only** reference panel with:

- Up to **5** recent **vendor** purchase/quote prices (name + price w/o tax)
- Up to **5** recent **client** sell prices from past quotes (name + price w/o tax)

Place it in the quote footer **left of Totals**, **above** Markup / Discount / Freight.

## Context

- Client sell history already exists via `getProductPriceHistory` / `GET /api/products/[id]/last-price`.
- Vendor last costs live in `VendorProductHistory` (one row per vendor + `productKey`).
- Quote footer today: left controls (markup, discount, freight, …) + right Totals in `quote-builder.tsx`.

## Approach

**A — Single product price-context API + footer panel (chosen)**

One fetch per focused catalog product; two compact side-by-side tables in the footer left column.

Rejected:

- **B** — Reuse last-price popup only (no dual vendor/client layout)
- **C** — One block per mapped line (too heavy for the footer)

## Behavior

### When it appears

- Track the **last focused quote line** that has a non-empty `productId`.
- Focus = catalog pick, catalog detail open, or focusing an editable control on that row (qty, sell, item, etc.).
- Custom / unmapped lines: hide tables or show a one-line empty hint (“Select a catalog product to see price history”).
- Switching focus to another mapped line refetches for that product.

### Interaction

- **Display only** — no click-to-apply sell or cost.
- Loading: skeleton or “Loading…” in each table.
- Empty: “No vendor history” / “No client history” per side.

### Layout

Footer left column stacks:

1. Price context (two tables)
2. Existing Markup / Discount / Freight / … controls

Totals column unchanged on the right.

Tables mirror the reference ERP layout (compact headers, ~5 rows, vendor | price and client | price).

## Data

### API

`GET /api/products/[id]/price-context?limit=5`

Auth/session same as other product routes.

Response shape:

```ts
{
  productId: string;
  vendors: Array<{
    vendorId: string;
    vendorName: string;
    note?: string; // optional tag/source label when available
    unitPrice: number;
    at: string; // ISO
  }>;
  clients: Array<{
    quoteId: string;
    quoteNumber: string;
    clientName: string;
    unitPrice: number;
    quotedAt: string; // ISO
  }>;
}
```

### Sources

- **Clients:** reuse / extend `getProductPriceHistory(productId, limit)` (past `QuoteLineItem` sell prices with buyer name). Default limit **5**.
- **Vendors:** query `VendorProductHistory` for specific product keys derived from the catalog product (code / sourceProductId / existing product-key helpers). Join vendor name. Order by `lastQuotedAt` desc, take `limit`.  
  Note: this is **last quoted cost per vendor**, not a full multi-row purchase ledger from one vendor. Document that limitation in UI copy only if both sides are empty often enough to confuse; otherwise keep headers as in the reference (“Vendor” / “Purchase price w/o tax”).

### Lib

Prefer `src/lib/product-price.ts` (or a thin sibling) for the combined loader so the route stays thin. Keep existing last-price route working (may call shared helpers).

## UI

- New small presentational component (e.g. `QuoteProductPriceContext`) used from `quote-builder.tsx` footer.
- Props: `productId | null`, fetched rows or loading/error.
- Fetch with existing app patterns (`useQuery` or `useEffect` + abort); key by `productId`.
- Style: compact, match quote footer density (not a large card stack). No purple/ERP chrome required — use existing QuoteFlow green tokens.

## Testing

- Lib/unit: vendor + client aggregation respects `limit`, skips zero/invalid prices where existing history already does.
- Optional component test: empty / loading / two-table render with fixtures.
- Manual: pick product → panel fills; focus another line → panel updates; unmapped line → empty hint; Totals layout still right-aligned.

## Out of scope

- Click-to-fill sell or vendor cost
- Editing or deleting history rows
- Importing full purchase ledgers from external ERP
- Showing history for custom (non-catalog) lines
