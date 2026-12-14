import {
  type BillingListStatusFilter,
  normalizeBillingListStatusKey,
} from "@/lib/billing-list-filter";

export function billingListUrlPath(
  pathname: string,
  params: URLSearchParams
): string {
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function parseBillingListStatusParam(
  raw: string | null | undefined,
  allowed: readonly string[]
): BillingListStatusFilter {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "ALL";
  const key = normalizeBillingListStatusKey(trimmed);
  if (key === "ALL") return "ALL";
  for (const allowedKey of allowed) {
    if (normalizeBillingListStatusKey(allowedKey) === key) return allowedKey;
  }
  return "ALL";
}

/** True when `?status=` should be stripped or rewritten to a canonical filter key. */
export function billingListStatusUrlNeedsNormalize(
  raw: string | null | undefined,
  allowed: readonly string[]
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  const parsed = parseBillingListStatusParam(raw, allowed);
  if (parsed === "ALL") return true;
  return trimmed !== parsed;
}

export function patchBillingListStatusParam(
  params: URLSearchParams,
  status: BillingListStatusFilter
): void {
  if (!status || status === "ALL") params.delete("status");
  else params.set("status", status);
}

export function buildBillingListCommittedSearch(input: {
  q: string;
  status: BillingListStatusFilter;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  if (input.status && input.status !== "ALL") params.set("status", input.status);
  return params.toString();
}

export function parseBillingListUrlState(
  params: URLSearchParams,
  allowed: readonly string[]
): { q: string; status: BillingListStatusFilter } {
  return {
    q: params.get("q") || "",
    status: parseBillingListStatusParam(params.get("status"), allowed),
  };
}

/** Merge list filter state into existing query params (preserves unrelated keys). */
export function mergeBillingListUrlParams(
  base: URLSearchParams,
  input: { q: string; status: BillingListStatusFilter }
): URLSearchParams {
  const params = new URLSearchParams(base.toString());
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  else params.delete("q");
  patchBillingListStatusParam(params, input.status);
  return params;
}