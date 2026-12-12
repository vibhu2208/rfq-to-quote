import { normalizeClientMasterForDisplay } from "@/lib/party-display-name";

function fieldHasValue(raw: unknown): boolean {
  if (raw == null) return false;
  if (typeof raw === "boolean") return true;
  return Boolean(String(raw).trim());
}

/** Fix known typos from imported ERP labels/values in the detail drawer. */
export function normalizeMasterDisplayText(text: string): string {
  return text.replace(/\bLibilities\b/gi, "Liabilities");
}

const CLIENT_FK_TO_NAME: Record<string, string> = {
  ClientCity: "CityName",
  ClientState: "StateName",
  ClientCountry: "CountryName",
  ClientType: "ClientTypeName",
  ManagedBy: "ManageName",
};

function hasDisplayValue(record: Record<string, unknown>, key: string): boolean {
  return fieldHasValue(record[key]);
}

function isZeroOrEmptyCode(raw: unknown): boolean {
  const text = String(raw ?? "").trim();
  if (!text) return true;
  return text === "0";
}

/** Whether a client master field should appear in the detail drawer (not “Show empty”). */
export function shouldShowClientMasterField(
  key: string,
  record: Record<string, unknown>
): boolean {
  const pairedName = CLIENT_FK_TO_NAME[key];
  if (pairedName) {
    if (hasDisplayValue(record, pairedName)) return false;
    if (isZeroOrEmptyCode(record[key])) return false;
  }

  const typeIdMatch = key.match(/^(.+)TypeId$/i);
  if (typeIdMatch) {
    const nameKey = `${typeIdMatch[1]}TypeName`;
    if (nameKey in record && hasDisplayValue(record, nameKey)) return false;
    if (isZeroOrEmptyCode(record[key])) return false;
  }

  const idSuffixMatch = key.match(/^(.+?)Id$/i);
  if (idSuffixMatch && idSuffixMatch[1]) {
    const base = idSuffixMatch[1];
    const nameCandidates = [`${base}Name`, `${base}TypeName`];
    for (const nameKey of nameCandidates) {
      if (nameKey in record && hasDisplayValue(record, nameKey)) return false;
    }
    if (isZeroOrEmptyCode(record[key])) return false;
  }

  if (/Type$/i.test(key) && key !== "ClientTypeName" && key !== "ProductTypeName") {
    const nameKey = `${key}Name`;
    if (nameKey in record && hasDisplayValue(record, nameKey)) return false;
    if (isZeroOrEmptyCode(record[key])) return false;
  }

  return true;
}

/** Drop hidden FK/code fields and normalize identity + typo text for the drawer. */
export function prepareClientMasterDetailView(
  data: Record<string, unknown>,
  party: Parameters<typeof normalizeClientMasterForDisplay>[1]
): Record<string, unknown> {
  const normalized = normalizeClientMasterForDisplay(data, party);
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(normalized)) {
    if (!shouldShowClientMasterField(key, normalized)) continue;
    if (raw == null) {
      out[key] = raw;
      continue;
    }
    if (typeof raw === "string") {
      out[key] = normalizeMasterDisplayText(raw);
      continue;
    }
    out[key] = raw;
  }
  return out;
}