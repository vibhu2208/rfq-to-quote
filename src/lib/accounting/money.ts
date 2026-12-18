/** QuoteLineItem.unitPrice / costPrice column: Decimal(12, 2). */
export const MAX_QUOTE_UNIT_PRICE = 9_999_999_999.99;

/** Quote header money columns (subtotal, tax, grand total): Decimal(14, 2). */
export const MAX_QUOTE_MONEY = 9_999_999_999_999.99;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Whole rupees → integer paise (half-up). */
export function toPaise(rupees: number): number {
  return Math.round(round2(rupees) * 100);
}

export function fromPaise(paise: number): number {
  return paise / 100;
}

/** Intra-state GST: each half from taxable × (rate/2), total = CGST + SGST. */
export function intraStateGstFromTaxable(
  taxable: number,
  taxRatePercent: number
): { cgstAmount: number; sgstAmount: number; taxAmount: number } {
  const taxablePaise = toPaise(taxable);
  const halfTaxPaise = Math.round((taxablePaise * taxRatePercent) / 200);
  const cgstAmount = fromPaise(halfTaxPaise);
  const sgstAmount = fromPaise(halfTaxPaise);
  return {
    cgstAmount,
    sgstAmount,
    taxAmount: fromPaise(halfTaxPaise * 2),
  };
}

export function igstFromTaxable(taxable: number, taxRatePercent: number): number {
  const taxablePaise = toPaise(taxable);
  return fromPaise(Math.round((taxablePaise * taxRatePercent) / 100));
}

export type GstSplitMode = "CGST_SGST" | "IGST" | "NONE";

/** Group taxable values by GST rate (rupees, 2 dp). */
export function sumTaxableByRate(
  buckets: Array<{ taxRate: number; taxable: number }>
): Map<number, number> {
  const byRate = new Map<number, number>();
  for (const { taxRate, taxable } of buckets) {
    const rate = Number(taxRate);
    if (rate <= 0 || taxable <= 0) continue;
    byRate.set(rate, round2((byRate.get(rate) || 0) + taxable));
  }
  return byRate;
}

/**
 * Statutory document GST: one rounded tax computation per rate bucket (not per line sum).
 */
export function aggregateGstFromTaxableByRate(
  taxableByRate: Map<number, number>,
  split: GstSplitMode
): {
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstAmount: number;
  gstByRate: Array<[number, number]>;
} {
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  const gstByRate: Array<[number, number]> = [];

  const rates = [...taxableByRate.keys()].sort((a, b) => a - b);
  for (const rate of rates) {
    const taxable = taxableByRate.get(rate) || 0;
    if (taxable <= 0) continue;
    if (split === "CGST_SGST") {
      const half = intraStateGstFromTaxable(taxable, rate);
      cgstAmount = round2(cgstAmount + half.cgstAmount);
      sgstAmount = round2(sgstAmount + half.sgstAmount);
      gstByRate.push([rate, half.taxAmount]);
    } else if (split === "IGST") {
      const igst = igstFromTaxable(taxable, rate);
      igstAmount = round2(igstAmount + igst);
      gstByRate.push([rate, igst]);
    }
  }

  const gstAmount = round2(cgstAmount + sgstAmount + igstAmount);
  return { cgstAmount, sgstAmount, igstAmount, gstAmount, gstByRate };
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

/** Non-negative integer in Indian numbering (crore / lakh / thousand / hundreds). */
export function indianIntegerWords(n: number): string {
  const value = Math.floor(n);
  if (value <= 0) return "";
  if (value >= 10_000_000) {
    const crorePart = Math.floor(value / 10_000_000);
    const rest = value % 10_000_000;
    const head = `${indianIntegerWords(crorePart)} Crore`;
    const tail = indianIntegerWords(rest);
    return tail ? `${head} ${tail}` : head;
  }
  const lakh = Math.floor(value / 100_000);
  const rem = value % 100_000;
  const thousand = Math.floor(rem / 1000);
  const hundred = rem % 1000;
  const parts: string[] = [];
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(threeDigits(hundred));
  return parts.join(" ");
}

/** Indian numbering: crore / lakh / thousand */
export function amountInWords(amount: number, currency = "Rupees"): string {
  const value = round2(Math.abs(amount));
  const rupees = Math.floor(value);
  const paise = Math.round((value - rupees) * 100);

  if (rupees === 0 && paise === 0) return `${currency} Zero Only`;

  const parts: string[] = [];
  const rupeeWords = indianIntegerWords(rupees);
  if (rupeeWords) parts.push(rupeeWords);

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
