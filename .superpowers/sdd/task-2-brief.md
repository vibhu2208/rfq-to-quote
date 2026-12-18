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

