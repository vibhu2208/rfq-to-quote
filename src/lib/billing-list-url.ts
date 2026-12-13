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