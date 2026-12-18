# Final Review: Quote Product Price Context

**Branch:** `feature/quote-product-price-context` (uncommitted, base 9b7582d)
**Reviewed against:** spec `2026-12-14-quote-product-price-context-design.md` and plan `2026-12-14-quote-product-price-context.md`
**Method:** read spec, plan and diff package. Spot-checked `product-price.ts`, `product-key.ts`, `schema.prisma` and the `quote-builder.tsx` footer. Ran one focused `eslint` on the four new or changed feature files. I did not re-run the test suite or mutate the tree.

## Verdict

**Merge-ready after fixing 1 trivial lint error (Important #1).** There are no Critical issues. The feature matches the plan and spec for placement, display-only behavior, limit, auth, and API shape.

| Severity | Count |
|----------|-------|
| Critical | 0 |
| Important | 2 |
| Minor | 8 |

---

## Strengths

- **Thin, well-factored lib.** Pure builders (`buildClientPriceContextRows`, `buildVendorPriceContextRowsFromQuoteCosts`) are exported and unit-tested. They dedupe by quote, skip non-positive and `NaN` prices, and respect `limit`.
- **API route matches the codebase pattern.** `requireSession`, `force-dynamic`, and async `params` follow the `last-price` route convention for this Next version. Limit parsing is defensive: NaN, 0, and negative values fall back or clamp, and the loader caps at 20.
- **Existing `getProductPriceHistory` and the last-price route are untouched**, so there is no regression risk there.
- **Component is purely presentational and display-only.** There are no buttons or click handlers. Loading, error, empty, and no-product states are all handled. `title` tooltips cover truncation, and `tabular-nums` is used for prices.
- **Footer wiring is minimal and correct.**
  - `useQuery` is keyed by `productId` and gated by `enabled`.
  - `onFocusCapture` on the row covers focusing any editable control on a mapped line. The state is only set when `line.productId` exists, so the "last mapped product" is kept when focus moves to custom lines.
  - `pickProduct` and `openMappedProductDetail` also set the id.
  - `data` is only passed when `isSuccess`, so stale data does not flash across products. `key={priceContextProductId}` remounts the panel per product.
  - The left column is `min-w-0 flex-1 flex-col`, so the panel sits above Markup/Discount and Totals stays on the right.
- **Vendor sourcing is sensible.** Per-quote cost snapshots come first, and `VendorProductHistory` tops up only when needed. It is gated by `isSpecificProductKey`, which avoids broad keys like `laptop-dell` polluting history. This is documented in the plan as the chosen deviation from the spec's history-only description.

---

## Issues

### Critical

None.

### Important

1. **Lint failure: `prefer-const`.**
   `src/lib/product-price.ts:288`: `let vendors = buildVendorPriceContextRowsFromQuoteCosts(...)` is never reassigned (it is only `.push`ed to). `eslint` exits 1 on this file. If CI or `next lint` gates the merge, this will fail it.
   *Fix:* change to `const vendors`.

2. **Vendor top-up can duplicate vendors already shown, and the dedupe key is mismatched.**
   `src/lib/product-price.ts:~333`: `seenVendor` is seeded from `vendors.map(v => v.vendorId)`. Those ids are synthetic `quote:<quoteId>` values, while history rows use real `vendorId`s. The check can therefore never match, so a vendor already displayed from a quote cost can appear again from `VendorProductHistory`, often with the same or a near price. The user sees a repeated vendor, and the history row exposes the raw product key as a "note" (see Minor #3). Separately, the quote-cost half dedupes per quote, not per vendor. Five recent quotes from one vendor fill the whole Vendor table and crowd out other vendors. The spec's "recent vendor … prices (name + price)" is closer to one row per vendor.
   *Fix:*
   - Dedupe the seen set by normalized `vendorName`, or
   - carry real `costVendorId` if available.
   - Consider collapsing quote-cost rows to one per vendor name (newest first) before the top-up.
   - Add a unit test for the merge.

### Minor

1. **Loader not unit-tested** (already noted). The quote-cost-then-history top-up, `capped` clamping, and the not-found path are untested. Extracting the merge into a pure helper would make Important #2 testable without Prisma mocks. The vendor builder also lacks a zero/invalid-price test case. The builders are only covered for the happy path plus one zero client case.
2. **Manual UI verification not run** (already noted). Footer layout, Totals alignment on narrow widths, and focus-follow behavior are unverified. The plan's Step 4 is outstanding.
3. **`note` surfaces the raw `productKey`.** The component renders `Vendor (laptop-dell-xps13-i7)`. That is an internal normalized key rather than a user-facing label. Prefer a friendlier source label (e.g. "history"), or hide it.
4. **Header cramped in the narrow price column.** `w-[5.5rem]` with uppercase "Purchase price w/o tax" and "Sale price w/o tax" will wrap to 2 to 3 lines at 10px. This conflicts with the "compact headers" spec intent. Consider a shorter header such as "Price w/o tax", or a wider column.
5. **`isFetching` drives the loading state**, so any background refetch (window refocus, remount) replaces the tables with "Loading price history…". Use `isLoading`, or add `staleTime` (e.g. 30 s). `queryKey` also has no invalidation after a quote save, which is acceptable for display-only.
6. **Stale `priceContextProductId`.** If the focused mapped line is deleted or its product is cleared, the panel keeps showing that product. The spec says "last focused line that has productId", so this is arguably within spec. Still, clearing when no line carries that id would be more accurate.
7. **Route error mapping.** Any non-"not found" error (including unexpected Prisma errors) returns 400 with the raw `e.message`. Unexpected failures should be 500 with a generic message, and detecting 404 by substring is brittle. This is the same pattern as the sibling route, so it is not a regression.
8. **Housekeeping nits.**
   - `vendorProductHistory` is loaded via a dynamic `await import("@/lib/product-key")` inside the function. A static import is simpler, as there is no cycle indicated.
   - The three Prisma queries run sequentially. The two `quoteLineItem` queries can be `Promise.all`'d.
   - The current quote's own saved line can appear in both tables, since the current quote is not excluded.
   - The inner footer block was not re-indented after wrapping (`<div className="flex flex-wrap items-end gap-2">` / `<div className="block">` at the same depth), which hurts readability.
   - Missing EOF newlines (already noted).
   - The earlier unrelated column-width edits in `quote-builder.tsx` should ideally be split into a separate commit (already noted).

---

## Plan / spec alignment

| Requirement | Status |
|-------------|--------|
| Display-only (no click-to-apply) | Met |
| Up to 5 vendor + 5 client rows (default limit 5, cap 20) | Met |
| Footer left of Totals, above Markup/Discount/Freight | Met (by diff; layout not manually verified) |
| Track last focused line with `productId` (pick, detail, row focus) | Met |
| Unmapped/custom lines: empty hint | Met (hint shown when no mapped product has been focused) |
| Loading / empty per side / error states | Met |
| `GET /api/products/[id]/price-context?limit=5`, session auth, response shape | Met |
| Clients from past `QuoteLineItem` sell prices with buyer name | Met |
| Vendors: quote costs first, `VendorProductHistory` top-up (plan deviation from spec) | Implemented as planned, with the dedupe flaw in Important #2 |
| `getProductPriceHistory` / last-price route keep working | Met (untouched); optional refactor to share the helper was not done, so the client logic is duplicated |
| Tests: aggregation respects limit, skips invalid prices | Partial (builders only; vendor zero-price and loader merge untested) |
| Optional component test | Not done (allowed) |
| Out of scope respected (no editing, no ledger import) | Met |

**Net:** the implementation is faithful to the approved plan. The remaining gaps are one lint error and one data-quality bug in the vendor merge, plus the documented minors. Fix Important #1 (one word) before merging. Fix Important #2 in this PR or track it as an immediate follow-up. Then run the manual footer check.
