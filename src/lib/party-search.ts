export function normalizePartySearchQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

const PHONE_LIKE_QUERY = /^[\d\s+\-().]+$/;

function stripDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function normalizeIndianPhoneDigits(digits: string): string {
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export function extractNormalizedPhoneSearchDigits(raw: string): string | null {
  if (!PHONE_LIKE_QUERY.test(raw)) return null;
  const digits = stripDigits(raw);
  if (digits.length < 4) return null;
  return normalizeIndianPhoneDigits(digits);
}

function partySearchTextKey(s: string): string {
  return normalizePartySearchQuery(s).toLowerCase();
}

function partyPhoneDigitStrings(party: {
  phone?: string | null;
  phone2?: string | null;
  contacts?: Array<{ phone?: string | null }>;
}): string[] {
  const sources = [
    party.phone,
    party.phone2,
    ...(party.contacts?.map((c) => c.phone) ?? []),
  ];
  const out: string[] = [];
  for (const value of sources) {
    if (!value) continue;
    const normalized = normalizeIndianPhoneDigits(stripDigits(value));
    if (normalized) out.push(normalized);
  }
  return out;
}

export function partyInitials(name: string): string {
  return name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0] || "")
    .join("")
    .toLowerCase();
}

export function looksLikeInitials(q: string): boolean {
  return /^[a-zA-Z0-9]{2,8}$/.test(q.trim());
}

export function scorePartySearchHit(
  party: {
    legalName: string;
    tradeName: string | null;
    gstinLegalName?: string | null;
    code: string;
    gstin: string | null;
    phone?: string | null;
    phone2?: string | null;
    contacts?: Array<{ phone?: string | null }>;
  },
  q: string
): number {
  const normalizedQ = normalizePartySearchQuery(q);
  const ql = normalizedQ.toLowerCase();
  if (!ql) return 0;

  const legal = partySearchTextKey(party.legalName);
  const trade = partySearchTextKey(party.tradeName || "");
  const gstLegal = partySearchTextKey(party.gstinLegalName || "");
  const code = (party.code || "").toLowerCase();
  const gstin = (party.gstin || "").toLowerCase();
  const legalInitials = partyInitials(party.legalName);
  const tradeInitials = partyInitials(party.tradeName || "");

  let score = 0;
  if (legal === ql || trade === ql || gstLegal === ql) score += 200;
  else if (
    legal.startsWith(ql) ||
    trade.startsWith(ql) ||
    gstLegal.startsWith(ql)
  )
    score += 140;
  else if (legal.includes(ql) || trade.includes(ql) || gstLegal.includes(ql))
    score += 90;

  if (legalInitials === ql || tradeInitials === ql) score += 170;
  else if (legalInitials.startsWith(ql) || tradeInitials.startsWith(ql)) score += 120;

  if (code === ql) score += 80;
  else if (code.includes(ql)) score += 40;
  if (gstin.includes(ql)) score += 50;

  const qPhone = extractNormalizedPhoneSearchDigits(normalizedQ);
  if (qPhone) {
    for (const stored of partyPhoneDigitStrings(party)) {
      if (stored.includes(qPhone)) {
        score += stored === qPhone ? 160 : 110;
        break;
      }
    }
  }

  return score;
}

export function rankPartiesByQuery<
  T extends {
    legalName: string;
    tradeName: string | null;
    code: string;
    gstin: string | null;
    phone?: string | null;
    phone2?: string | null;
    contacts?: Array<{ phone?: string | null }>;
  },
>(parties: T[], q: string): T[] {
  const normalized = normalizePartySearchQuery(q);
  if (!normalized) return parties;
  return [...parties].sort((a, b) => {
    const diff = scorePartySearchHit(b, normalized) - scorePartySearchHit(a, normalized);
    if (diff !== 0) return diff;
    return a.legalName.localeCompare(b.legalName);
  });
}