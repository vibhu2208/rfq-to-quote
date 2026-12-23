import type { ProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";

export function productSelectionsSaveErrorMessage(
  data: unknown,
  fallback = "Could not save product selections"
): string {
  if (data && typeof data === "object" && "error" in data) {
    const err = (data as { error?: unknown }).error;
    if (typeof err === "string" && err.trim()) return err.trim();
    if (err && typeof err === "object" && "message" in err) {
      const msg = (err as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) return msg.trim();
    }
  }
  return fallback;
}

export async function patchRfqProductSelections(
  rfqId: string,
  payload: ProductSelectionsPayload,
  init?: Pick<RequestInit, "keepalive" | "signal">
): Promise<
  | { ok: true; productSelections: ProductSelectionsPayload }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/rfqs/${rfqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productSelections: payload }),
      ...init,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        error: productSelectionsSaveErrorMessage(data),
      };
    }
    const stored =
      data &&
      typeof data === "object" &&
      "productSelections" in data &&
      (data as { productSelections?: ProductSelectionsPayload }).productSelections
        ? (data as { productSelections: ProductSelectionsPayload }).productSelections
        : payload;
    return { ok: true, productSelections: stored };
  } catch {
    return { ok: false, error: "Could not save product selections" };
  }
}