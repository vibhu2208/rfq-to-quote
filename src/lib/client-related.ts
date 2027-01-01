const MIN_COMPANY_NAME = 4;

export type ClientIdentity = {
  id: string;
  legalName: string;
  tradeName?: string | null;
  gstinLegalName?: string | null;
  gstin?: string | null;
  email?: string | null;
};

export const CLIENT_BOOKS_BALANCE_NOTE =
  "Opening balance is the figure stored on the client master. Recent activity below is built from quotes in QuoteFlow.";

function clean(value: string | null | undefined) {
  return String(value || "").trim();
}

/** Collapse whitespace for stable buyer↔client company matching. */
export function normalizeCompanyName(company: string): string {
  return clean(company).replace(/\s+/g, " ").toLowerCase();
}

/** Company names long enough to match quotes and leads without colliding. */
export function clientMatchNames(
  client: Pick<ClientIdentity, "legalName" | "tradeName" | "gstinLegalName">
): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of [client.legalName, client.tradeName, client.gstinLegalName]) {
    const name = clean(raw);
    if (name.length < MIN_COMPANY_NAME) continue;
    const key = normalizeCompanyName(name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

function equalsFold(left: string | null | undefined, right: string | null | undefined) {
  const a = clean(left).toLowerCase();
  const b = clean(right).toLowerCase();
  return Boolean(a) && a === b;
}

function buyerFieldMatchesName(
  field: string | null | undefined,
  name: string
): boolean {
  const value = clean(field);
  if (!value) return false;
  return (
    equalsFold(value, name) ||
    normalizeCompanyName(value) === normalizeCompanyName(name)
  );
}

export function quoteMatchesClient(
  quote: {
    buyerCompany?: string | null;
    buyerName?: string | null;
    buyerGstin?: string | null;
    buyerEmail?: string | null;
    rfqPartyId?: string | null;
  },
  client: ClientIdentity
): boolean {
  if (quote.rfqPartyId && quote.rfqPartyId === client.id) return true;
  if (equalsFold(quote.buyerGstin, client.gstin)) return true;
  if (equalsFold(quote.buyerEmail, client.email)) return true;
  return clientMatchNames(client).some((name) => {
    if (buyerFieldMatchesName(quote.buyerCompany, name)) return true;
    if (!buyerFieldMatchesName(quote.buyerName, name)) return false;
    const company = clean(quote.buyerCompany);
    return !company || buyerFieldMatchesName(company, name);
  });
}

/** Footer label when quote activity shows fewer rows than the client's quote total. */
export function quoteActivitySummary(shown: number, total: number): string | null {
  if (total === 0 || shown >= total) return null;
  return `Showing ${shown} of ${total} quotes`;
}

export function leadMatchesClient(
  lead: {
    partyId?: string | null;
    customerCompany?: string | null;
    customerEmail?: string | null;
  },
  client: ClientIdentity
): boolean {
  if (lead.partyId && lead.partyId === client.id) return true;
  if (equalsFold(lead.customerEmail, client.email)) return true;
  return clientMatchNames(client).some((name) =>
    equalsFold(lead.customerCompany, name)
  );
}
