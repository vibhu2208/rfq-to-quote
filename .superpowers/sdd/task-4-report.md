# Task 4 Report: Wire QuoteProductPriceContext into quote-builder footer

## Status

**Complete** — implementation matches `task-4-brief.md`.

## Commits

None (per instructions).

## Summary

Modified `src/components/quote-builder.tsx`:

1. **State** — `priceContextProductId` tracks the last focused mapped catalog product.
2. **Focus drivers** — `setPriceContextProductId` in `pickProduct`, `openMappedProductDetail`, and `onFocusCapture` on line `<tr>` (only when `line.productId` is set; unmapped focus leaves the previous mapped id visible).
3. **Data** — `useQuery` with key `["product-price-context", priceContextProductId]`, `GET /api/products/[id]/price-context?limit=5`, typed as `ProductPriceContext`.
4. **UI** — Imported `QuoteProductPriceContext`; footer left column is `flex-col` with the panel above Markup/Discount/Freight; Totals unchanged on the right.
5. **Stale UI guard** — `key={priceContextProductId ?? "none"}`; `loading={isFetching}`; `data` only when `isSuccess`.

## Manual verification

Not run in this session. Suggested checks (brief Step 4):

- Pick catalog product → footer tables or empty states.
- Focus another mapped line → panel updates.
- Focus custom line → last mapped context remains.
- Totals right, markup below panel; no click-to-apply.

## Concerns

- Initial footer shows placeholder until user picks/focuses a mapped line (`priceContextProductId` starts `null`).
- `onFocusCapture` on `<tr>` updates on any focus within the row (intended).
- No automated tests added; display-only.

## Files changed

- `src/components/quote-builder.tsx`