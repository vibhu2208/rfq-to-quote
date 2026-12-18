import { quoteBuyerContactParts } from "@/lib/quote-format";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMatchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Six-digit PIN segment or digits extracted from a segment. */
function pinFromSegment(segment: string): string | null {
  const trimmed = segment.trim();
  if (/^\d{6}$/.test(trimmed)) return trimmed;
  const embedded = trimmed.match(/(?:^|\D)(\d{6})(?:\D|$)/);
  return embedded?.[1] ?? null;
}

function pinPresentInText(pin: string, text: string): boolean {
  if (!pin || pin.length !== 6) return false;
  const re = new RegExp(`(?:^|[^\\d])${pin}(?:[^\\d]|$)`);
  return re.test(text);
}

/**
 * True when `segment` is already represented in `priorText` (case-insensitive).
 * Used when joining billing fields and when stripping redundant comma-separated parts.
 */
export function addressSegmentRedundant(segment: string, priorText: string): boolean {
  const seg = segment.trim();
  if (!seg) return true;
  const prior = priorText.trim();
  if (!prior) return false;

  const segNorm = normalizeMatchText(seg);
  const priorNorm = normalizeMatchText(prior);

  if (segNorm.length >= 3 && priorNorm.includes(segNorm)) {
    return true;
  }

  const pin = pinFromSegment(seg);
  if (pin && /^\d{6}$/.test(seg)) {
    return pinPresentInText(pin, prior);
  }

  if (!segNorm.includes(" ")) {
    const re = new RegExp(`\\b${escapeRegExp(segNorm)}\\b`, "i");
    return re.test(prior);
  }

  return priorNorm.includes(segNorm);
}

export function formatQuoteBuyerAddressParts(parts: {
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}): string {
  const segments: string[] = [];
  let accumulated = "";

  const tryAppend = (value?: string | null) => {
    const v = value?.trim();
    if (!v) return;
    if (accumulated && addressSegmentRedundant(v, accumulated)) return;
    segments.push(v);
    accumulated = segments.join(", ");
  };

  tryAppend(parts.addressLine1);
  tryAppend(parts.city);
  tryAppend(parts.state);
  tryAppend(parts.postalCode);

  return segments.join(", ");
}

export function dedupeQuoteBuyerAddress(address: string): string {
  const trimmed = address.trim();
  if (!trimmed) return "";

  const parts = trimmed.split(/\s*,\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts.join(", ");

  const kept: string[] = [];
  let prior = "";

  for (const part of parts) {
    if (!prior) {
      kept.push(part);
      prior = part;
      continue;
    }
    if (addressSegmentRedundant(part, prior)) continue;
    kept.push(part);
    prior = kept.join(", ");
  }

  return kept.join(", ");
}

function buyerStateForContact(state: string | null | undefined, address: string): string {
  const s = state?.trim() || "";
  if (!s) return "";
  if (addressSegmentRedundant(s, address)) return "";
  return s;
}

/** Address + contact line for quote PDF and HTML preview (does not mutate stored data). */
export function resolveQuoteBuyerDisplay(input: {
  buyerAddress?: string | null;
  buyerState?: string | null;
  buyerPhone?: string | null;
  buyerGstin?: string | null;
}): {
  buyerAddress: string;
  buyerContact: ReturnType<typeof quoteBuyerContactParts>;
} {
  const buyerAddress = dedupeQuoteBuyerAddress(input.buyerAddress?.trim() || "");
  const buyerContact = quoteBuyerContactParts({
    state: buyerStateForContact(input.buyerState, buyerAddress),
    phone: input.buyerPhone,
    gstin: input.buyerGstin,
  });
  return { buyerAddress, buyerContact };
}