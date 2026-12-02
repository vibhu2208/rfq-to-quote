/** QuoteLineItem.unitPrice / costPrice column: Decimal(12, 2). */
export const MAX_QUOTE_UNIT_PRICE = 9_999_999_999.99;

/** Quote header money columns (subtotal, tax, grand total): Decimal(14, 2). */
export const MAX_QUOTE_MONEY = 9_999_999_999_999.99;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Intra-state GST: each half from taxable × (rate/2), total = CGST + SGST. */
export function intraStateGstFromTaxable(
  taxable: number,
  taxRatePercent: number
): { cgstAmount: number; sgstAmount: number; taxAmount: number } {
  const halfRate = taxRatePercent / 2;
  const cgstAmount = round2((taxable * halfRate) / 100);
  const sgstAmount = round2((taxable * halfRate) / 100);
  return {
    cgstAmount,
    sgstAmount,
    taxAmount: round2(cgstAmount + sgstAmount),
  };
}

export function igstFromTaxable(taxable: number, taxRatePercent: number): number {
  return round2((taxable * taxRatePercent) / 100);
}

/** Clamp a non-negative money amount into the quote unit-price column range. */
export function clampQuoteUnitPrice(n: number, fallback = 0): number {
  if (!Number.isFinite(n) || n < 0) return fallback;
  return round2(Math.min(MAX_QUOTE_UNIT_PRICE, n));
}

export function isQuoteUnitPriceInRange(n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= MAX_QUOTE_UNIT_PRICE;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v) || 0;
  if (typeof v === "object" && v !== null && "toNumber" in v) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return Number(v) || 0;
}

const ones = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ones[n];
  return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`.trim();
}

function threeDigits(n: number): string {
  if (n < 100) return twoDigits(n);
  return `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${twoDigits(n % 100)}` : ""}`.trim();
}

/** Indian numbering: crore / lakh / thousand */
export function amountInWords(amount: number, currency = "Rupees"): string {
  const value = round2(Math.abs(amount));
  const rupees = Math.floor(value);
  const paise = Math.round((value - rupees) * 100);

  if (rupees === 0 && paise === 0) return `${currency} Zero Only`;

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const hundred = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(threeDigits(hundred));

  let text = `${currency} ${parts.join(" ")}`;
  if (paise) text += ` and ${twoDigits(paise)} Paise`;
  return `${text} Only`;
}

export function formatMoney(n: number | string, currency = "INR"): string {
  const value = typeof n === "string" ? Number(n) : n;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(value || 0);
}
