import { parseApiJson } from "@/lib/fetch-error";

export type RfqMatchesPayload = {
  keywords?: string[];
  matches?: unknown[];
  itemMatches?: unknown[];
  requirements?: unknown[];
  error?: string;
  aiEligible?: boolean;
  reranked?: boolean;
};

export const rfqKeys = {
  all: ["rfq"] as const,
  matches: (rfqId: string, skipAi: boolean) =>
    [...rfqKeys.all, rfqId, "matches", skipAi ? "weighted" : "full"] as const,
  inventoryBalances: (productIdsKey: string) =>
    ["inventory", "balances", productIdsKey] as const,
};

export function stableSortedProductIdsKey(productIds: string[] | null | undefined): string {
  if (!productIds?.length) return "";
  return [...new Set(productIds.filter(Boolean))].sort().join(",");
}

export async function fetchRfqMatches(
  rfqId: string,
  opts?: { skipAi?: boolean; refresh?: boolean; signal?: AbortSignal }
): Promise<RfqMatchesPayload & { ok: boolean }> {
  const qs = new URLSearchParams();
  if (opts?.skipAi) qs.set("skipAi", "1");
  if (opts?.refresh) qs.set("refresh", "1");
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  const res = await fetch(`/api/rfqs/${rfqId}/matches${suffix}`, {
    signal: opts?.signal,
  });
  const data = await parseApiJson<RfqMatchesPayload>(
    res,
    "Could not match catalog products"
  );
  return { ...data, ok: res.ok };
}

export async function fetchInventoryBalancesMap(
  productIdsKey: string,
  signal?: AbortSignal
): Promise<Record<string, number>> {
  if (!productIdsKey) return {};
  const res = await fetch(
    `/api/inventory/balances?sync=false&map=1&productIds=${encodeURIComponent(productIdsKey)}`,
    { signal }
  );
  if (!res.ok) return {};
  const data = (await res.json()) as {
    map?: Record<string, unknown>;
    balances?: Array<{ productId: string; quantityOnHand: number }>;
  };
  const map: Record<string, number> = {};
  if (data.map && typeof data.map === "object") {
    for (const [productId, qty] of Object.entries(data.map)) {
      const n = Number(qty);
      if (Number.isFinite(n)) map[productId] = n;
    }
  } else {
    for (const row of data.balances || []) {
      map[row.productId] = row.quantityOnHand;
    }
  }
  return map;
}