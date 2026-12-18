# Task 4 Review — Wire price context into quote-builder footer

**Reviewer:** Task-scoped gate (spec + quality)  
**Diff:** `.superpowers/sdd/task-4-review-package.diff`  
**Brief:** `.superpowers/sdd/task-4-brief.md`  
**Report:** `.superpowers/sdd/task-4-report.md`

**Scope:** Price-context wiring only (`priceContextProductId`, `useQuery`, `QuoteProductPriceContext` placement, `pickProduct` / `openMappedProductDetail` / `onFocusCapture`). Column-width UI, alias copy/revert removal, and other quote-builder edits in the same diff are **out of scope** for this gate.

**Global constraints checked:** Display-only panel; footer left of Totals and above Markup/Discount; last focused mapped `productId`; `useQuery` → `GET /api/products/[id]/price-context?limit=5`.

---

### Spec Compliance

| Brief step | Result |
|------------|--------|
| **Step 1 — Track focused mapped product** | ✅ `priceContextProductId` state; set in `pickProduct` after `updateLine` / catalog patch; set in `openMappedProductDetail` when `line.productId` exists; `onFocusCapture` on line `<tr>` only when `line.productId` is set (unmapped focus keeps prior mapped id). |
| **Step 2 — Fetch with useQuery** | ✅ Key `["product-price-context", priceContextProductId]`, `enabled: Boolean(priceContextProductId)`, fetch URL with `limit=5`, JSON error handling, return typed as `ProductPriceContext`. |
| **Step 3 — Footer placement** | ✅ Import `QuoteProductPriceContext`; left column `flex min-w-0 flex-1 flex-col gap-2` with panel above existing Markup/Discount/Freight row; Totals block remains right sibling (`min-w-[18rem] …`). |
| **Step 4 — Manual verification** | ⚠️ Not run in report; cannot confirm runtime behavior from static review. |

- **Verdict:** **Spec ✅** — Price-context wiring matches the brief and global placement/focus rules. Implementation adds defensive props beyond the brief snippet (see Extra); none contradict the spec.

- **Missing:** None for Task 4 wiring.

- **Extra (acceptable):**
  - `key={priceContextProductId ?? "none"}` on `QuoteProductPriceContext` — remount on product change; reduces stale table flash.
  - `data` gated with `priceContextQuery.isSuccess` instead of bare `priceContextQuery.data ?? null` — avoids showing cached data from a prior query key while the new fetch is in flight (pairs well with omitting `placeholderData` on this query).

- **Misunderstood:** None identified.

- ⚠️ **Cannot verify from diff alone:**
  - Live footer layout (Totals right, markup below panel, no click-to-apply) — depends on Task 3 component (reviewed display-only) and manual Step 4.
  - Auth/session behavior of the API when the footer fetch runs (Task 2 dependency).

---

### Strengths

- **Focus model matches design** — Only mapped lines update `priceContextProductId`; catalog pick and mapped product detail both set id; aligns with “last focused line that has `productId`.”
- **Query wiring** — Same `useQuery` + `fetch` + error message pattern as the brief; `enabled` prevents calls when id is null.
- **Footer structure** — Correct nesting: stacked left column + unchanged Totals column inside `justify-between` footer row.
- **Display-only boundary** — Wiring passes props only; no new handlers on price tables (behavior remains in `quote-product-price-context.tsx`).

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None._

#### Minor (Nice to Have)

1. **`quote-builder.tsx` — `loading={priceContextQuery.isFetching}`** — Matches the brief, but any background refetch replaces visible tables with the global “Loading price history…” line (`QuoteProductPriceContext` checks `loading` before rendering data). Optional: use `isPending` / `isLoading` for first load only, or show skeleton tables while refetching.
2. **`quote-builder.tsx` — type import** — `return body as import("@/lib/product-price").ProductPriceContext` works but is noisy; a top-level `import type { ProductPriceContext }` would match surrounding imports.
3. **`priceContextQuery` options** — No `staleTime` (unlike nearby stock query). Acceptable for freshness; optional small `staleTime` if refetch-on-focus becomes noisy.
4. **Working tree hygiene** — The review package diff bundles unrelated quote-builder changes (table column widths, alias copy/revert UI removal, etc.). Task 4 wiring itself is coherent; consider splitting commits or PRs so footer work is reviewable in isolation.
5. **Verification gap** — Report documents manual checks as suggested but not executed; run brief Step 4 before merge.

---

### Assessment

| Gate | Verdict |
|------|---------|
| **Spec compliance** | **✅** |
| **Code quality** | **Approved with notes** |

**Reasoning:** All required state, fetch, and footer integration points are present and consistent with the brief and global constraints. Defensive `key` + `isSuccess` data gating improve correctness without conflicting with the spec. Quality notes are UX polish, style, verification, and diff scope — not blockers for Task 4.

---

### Checklist (global constraints)

| Item | Result |
|------|--------|
| Display only (no price apply from panel) | ✅ Wiring adds no mutation; component is read-only tables |
| Footer: left of Totals, above Markup/Discount | ✅ Layout in footer block |
| Last focused mapped `productId` | ✅ State + focus/pick/detail handlers |
| `useQuery` → `/api/products/[id]/price-context?limit=5` | ✅ |