import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { quoteScopeWhere } from "@/lib/access/where";
import {
  getProductPriceHistory,
  recordProductLastPrice,
} from "@/lib/product-price";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  price: z.coerce.number().nonnegative(),
});

/** Current last price + recent quote history for the product. */
export async function GET(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  try {
    const data = await getProductPriceHistory(id, 4, quoteScopeWhere(scope));
    return NextResponse.json(data);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not load price history";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid price" }, { status: 400 });
  }

  try {
    const updated = await recordProductLastPrice(id, parsed.data.price);
    return NextResponse.json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not save price";
    const status = message.includes("Record to update does not exist") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
