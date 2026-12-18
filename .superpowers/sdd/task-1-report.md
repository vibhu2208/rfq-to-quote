# Task 1 Report: Pure helpers + lib loader for price context

## Status

**DONE**

## Summary

Added `ProductPriceContext*` types, `buildClientPriceContextRows`, `buildVendorPriceContextRowsFromQuoteCosts`, and `getProductPriceContext` to `src/lib/product-price.ts`. Added unit tests in `src/lib/__tests__/product-price-context.test.ts`. Did not refactor `getProductPriceHistory` (optional per brief; return shape unchanged). No API routes or UI changes. No git commit.

## Files changed

| File | Action |
|------|--------|
| `src/lib/product-price.ts` | Modified — appended types, builders, `getProductPriceContext` |
| `src/lib/__tests__/product-price-context.test.ts` | Created — 3 builder tests |

## TDD evidence

### RED — Step 2

Command:

```text
npx vitest run src/lib/__tests__/product-price-context.test.ts
```

Output (excerpt):

```text
 ❯ src/lib/__tests__/product-price-context.test.ts (3 tests | 3 failed) 10ms
   ❯ buildClientPriceContextRows (2)
     × dedupes by quoteId and respects limit newest-first order 6ms
     × skips non-positive unit prices 1ms
   ❯ buildVendorPriceContextRowsFromQuoteCosts (1)
     × dedupes by quoteId, keeps vendor name and price, respects limit 1ms

 FAIL  ... TypeError: buildClientPriceContextRows is not a function
 FAIL  ... TypeError: buildClientPriceContextRows is not a function
 FAIL  ... TypeError: buildVendorPriceContextRowsFromQuoteCosts is not a function

 Test Files  1 failed (1)
      Tests  3 failed (3)
```

Failure mode matched expectation: missing exports.

### GREEN — Step 4

Command:

```text
npx vitest run src/lib/__tests__/product-price-context.test.ts
```

Output:

```text
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

### Regression check

Command:

```text
npx vitest run src/lib/__tests__/product-price.test.ts
```

Output:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

## Self-review

### Requirements coverage

- [x] Types: `ProductPriceContextVendorRow`, `ProductPriceContextClientRow`, `ProductPriceContext`
- [x] `buildClientPriceContextRows` — dedupe by `quoteId`, limit, skip non-positive prices, trim client name fallback
- [x] `buildVendorPriceContextRowsFromQuoteCosts` — dedupe by `quoteId`, `vendorId: quote:{id}`, limit
- [x] `getProductPriceContext` — product lookup, capped limit (1–20), sell/cost line queries, vendor history backfill via `product-key`
- [x] Existing exports in `product-price.ts` preserved
- [x] `getProductPriceHistory` untouched (same return shape)

### Design notes

- `getProductPriceContext` is only covered indirectly by builder tests; integration/DB tests are out of scope for Task 1 per brief.
- Vendor history merge uses dynamic import of `@/lib/product-key` as specified.

### Concerns

- None blocking. `getProductPriceContext` would benefit from mocked Prisma tests in a later task.

## Commits

None (per plan / user rule).

## Final-review fix

**Status:** DONE (no commit)

**Changes:**

- `src/lib/product-price.ts`: `prefer-const` — `const vendors` with `.push` for history rows; added `normalizeVendorNameKey`; vendor rows dedupe by trimmed/lowercased vendor name in `buildVendorPriceContextRowsFromQuoteCosts` and when backfilling from `VendorProductHistory`.
- `src/lib/__tests__/product-price-context.test.ts`: new case — same vendor name on two `quoteId`s yields one row (newest kept).

**Tests:**

```text
npx vitest run src/lib/__tests__/product-price-context.test.ts src/lib/__tests__/product-price.test.ts

 Test Files  2 passed (2)
      Tests  8 passed (8)
```