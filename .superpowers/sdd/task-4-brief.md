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

