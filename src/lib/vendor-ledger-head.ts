/**
 * Conservative classifier for accounting ledger heads mis-synced as vendors.
 * Patterns are intentional — see PR description for the full list.
 */
export const VENDOR_LEDGER_HEAD_PATTERN_LABELS = [
  "POST OFFICE (prefix)",
  "LATE DELIVERY / PAYMENT CHARGES",
  "BANK CHARGES / BANK COMMISSION / BANK INTEREST",
  "ACCRUED (interest / expense heads)",
  "INTEREST ON (FDR, NSC, loans, etc.)",
  "INTT / INTT. (interest abbreviations)",
  "ACCOUNTING CHARGES and generic … CHARGES ledger heads",
  "TRADE/CASH/SPECIAL DISCOUNT and DISCOUNT ALLOWED/RECEIVED",
  "ROUND OFF",
  "TDS / TCS payable or receivable",
  "IGST/CGST/SGST/GST PAYABLE, INPUT, OUTPUT, RECEIVABLE",
  "CASH IN HAND / CASH BOOK / CASH ACCOUNT",
  "SALARY / WAGES / RENT (ledger titles)",
  "DEPRECIATION",
  "PROVISION (for …)",
  "CAPITAL / LOAN FROM / LOAN TO / SUSPENSE",
] as const;

const TRADING_COMPANY_SUFFIX =
  /\b(PRIVATE\s+LIMITED|PVT\.?\s*LTD\.?|LIMITED|LLP|LLP\.|ENTERPRISES|INDUSTRIES|TRADERS|TRADING|SUPPLIERS?|SERVICES|SYSTEMS|SOLUTIONS)\b/i;

const LEDGER_REGEXES: RegExp[] = [
  /^POST OFFICE\b/i,
  /\bLATE DELIVERY\b/i,
  /\bPAYMENT CHARGES\b/i,
  /\bBANK CHARGES\b/i,
  /\bBANK COMMISSION\b/i,
  /\bBANK INTEREST\b/i,
  /\bACCOUNTING CHARGES\b/i,
  /\bACCRUED\b/i,
  /\bINTEREST ON\b/i,
  /\bACCRUED INTEREST\b/i,
  /\bINTT\.?\b/i,
  /\bINTT\s+RECEIVED\b/i,
  /\bROUND\s*OFF\b/i,
  /\bTDS\s+(PAYABLE|RECEIVABLE)\b/i,
  /\bTCS\s+(PAYABLE|RECEIVABLE)\b/i,
  /\b(IGST|CGST|SGST|GST)\s+(PAYABLE|INPUT|OUTPUT|RECEIVABLE)\b/i,
  /\bCASH\s+(IN HAND|BOOK|ACCOUNT)\b/i,
  /\b(TRADE|CASH|SPECIAL)\s+DISCOUNT\b/i,
  /\bDISCOUNT\s+(ALLOWED|RECEIVED)\b/i,
  /\bDEPRECIATION\b/i,
  /\bPROVISION\b/i,
  /\bCAPITAL\b/i,
  /\bLOAN\s+(FROM|TO)\b/i,
  /\bSUSPENSE\b/i,
  /\bSALARY\b/i,
  /\bWAGES\b/i,
  /\bRENT\b/i,
  // Ledger-style "… CHARGES" (not product vendors named "Service Charges Co.")
  /\bCHARGES\s*$/i,
  /\b[A-Z][A-Z0-9 /.-]{2,}\s+CHARGES\b/,
];

function looksLikeTradingCompany(name: string): boolean {
  return TRADING_COMPANY_SUFFIX.test(name);
}

/** True when the vendor name is almost certainly a books ledger head, not a supplier. */
export function classifyVendorLedgerHead(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();

  for (const re of LEDGER_REGEXES) {
    if (!re.test(trimmed) && !re.test(upper)) continue;
    if (looksLikeTradingCompany(trimmed) && !/\b(ACCRUED|CHARGES|SUSPENSE|PROVISION)\b/i.test(trimmed)) {
      continue;
    }
    return true;
  }
  return false;
}

export function vendorDirectoryWhereClause(): { isLedgerHead: false } {
  return { isLedgerHead: false };
}