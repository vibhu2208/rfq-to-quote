export const CAMPAIGN_INVALID_PHONE_SKIP_REASON =
  "Invalid or non-dialable phone number";

/**
 * Normalize telemarketing/campaign phones to 10-digit Indian numbers.
 * Accepts 10-digit national numbers or 12-digit strings with a leading 91 country code.
 * Rejects 11-digit and 13–15-digit garbage (e.g. 1234567890123).
 */
export function normalizeDialableIndianPhone(raw: string): string | null {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  while (digits.startsWith("0") && digits.length > 10) {
    digits = digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10) return null;
  if (!/^[1-9]\d{9}$/.test(digits)) return null;
  return digits;
}

export function isDialableIndianPhone(raw: string): boolean {
  return normalizeDialableIndianPhone(raw) != null;
}