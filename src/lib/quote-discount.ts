import { round2 } from "@/lib/accounting/money";

export type QuoteDiscountMethod = "header" | "lines";

/** Exclusive discount scope for the quote discount dialog (never both). */
export type QuoteDiscountMethods = {
  method: QuoteDiscountMethod;
};

export function exclusiveDiscountMethods(
  method: QuoteDiscountMethod
): QuoteDiscountMethods {
  return { method };
}

/** Prefer an existing applied scope; default to whole-quote. */
export function inferDiscountMethods(input: {
  headerPercent?: number | null;
  hasLineDiscount?: boolean;
}): QuoteDiscountMethods {
  const header = clampDiscountPercent(input.headerPercent ?? 0) > 0;
  const lines = Boolean(input.hasLineDiscount);
  if (lines && !header) return { method: "lines" };
  return { method: "header" };
}

export type PricedLine = {
  qty: number;
  unitPrice: number;
  discountPercent?: number;
};

export function shouldChooseQuoteDiscountMethod(input: {
  quoteStatus?: string | null;
  lastReplyIntent?: string | null;
}): boolean {
  return (
    input.quoteStatus === "UNDER_NEGOTIATION" ||
    input.lastReplyIntent === "COUNTER_OFFER"
  );
}

export function clampDiscountPercent(percent: number): number {
  const p = Number(percent);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, p);
}

/** Sell price after a per-product discount %. */
export function effectiveUnitPrice(
  unitPrice: number,
  discountPercent?: number | null
): number {
  const p = clampDiscountPercent(discountPercent ?? 0);
  return round2(Math.max(0, Number(unitPrice) || 0) * (1 - p / 100));
}

/** Pre-tax part of an amount that already includes GST. */
export function preTaxAmount(amount: number, taxRate: number): number {
  const rate = Math.max(0, Number(taxRate) || 0);
  return round2(((Number(amount) || 0) * 100) / (100 + rate));
}

export type TaxablePricedLine = PricedLine & {
  taxRate: number;
  taxInclusive?: boolean;
};

/** Unit price before GST. The "includes tax" flag only applies on GST quotes. */
export function preTaxUnitPrice(
  line: { unitPrice: number; taxRate: number; taxInclusive?: boolean },
  withGst: boolean
): number {
  return withGst && line.taxInclusive
    ? preTaxAmount(line.unitPrice, line.taxRate)
    : line.unitPrice;
}

/** Taxable value, GST and payable amount for one line. */
export function quoteLineAmounts(line: TaxablePricedLine, withGst: boolean) {
  const gross = round2(
    Number(line.qty) * effectiveUnitPrice(line.unitPrice, line.discountPercent)
  );
  const inclusive = withGst && Boolean(line.taxInclusive);
  const taxable = inclusive ? preTaxAmount(gross, line.taxRate) : gross;
  const tax = !withGst
    ? 0
    : inclusive
      ? round2(gross - taxable)
      : round2((taxable * Math.max(0, line.taxRate)) / 100);
  return { taxable, tax, amount: round2(taxable + tax) };
}

export function lineSubtotal(lines: PricedLine[]): number {
  return round2(
    lines.reduce((sum, line) => {
      const unit = effectiveUnitPrice(line.unitPrice, line.discountPercent);
      return sum + round2(Number(line.qty) * unit);
    }, 0)
  );
}

/** Line sum before any per-product or whole-quote discount. */
export function grossLineSubtotal(lines: PricedLine[]): number {
  return round2(
    lines.reduce((sum, line) => {
      const qty = Number(line.qty);
      const price = Math.max(0, Number(line.unitPrice) || 0);
      if (!(qty > 0)) return sum;
      return sum + round2(qty * price);
    }, 0)
  );
}

export type LineDiscountSummary = {
  pricedLineCount: number;
  discountedLineCount: number;
  distinctNonZeroPercents: number[];
  hasMixedLineDiscounts: boolean;
};

/** Inspect per-line discount % on priced rows (qty and unit price > 0). */
export function summarizeExistingLineDiscounts(
  lines: Array<{
    qty: number;
    unitPrice: number;
    discountPercent?: number | null;
  }>
): LineDiscountSummary {
  const priced = lines.filter(
    (line) => Number(line.qty) > 0 && Math.max(0, Number(line.unitPrice) || 0) > 0
  );
  const discountedLineCount = priced.filter(
    (line) => clampDiscountPercent(line.discountPercent ?? 0) > 0
  ).length;
  const distinctNonZeroPercents = [
    ...new Set(
      priced
        .map((line) => clampDiscountPercent(line.discountPercent ?? 0))
        .filter((p) => p > 0)
    ),
  ].sort((a, b) => a - b);
  const hasAnyLineDiscount = discountedLineCount > 0;
  const uniform = uniformLineDiscountPercent(priced);
  const hasMixedLineDiscounts =
    hasAnyLineDiscount && uniform === null;
  return {
    pricedLineCount: priced.length,
    discountedLineCount,
    distinctNonZeroPercents,
    hasMixedLineDiscounts,
  };
}

export function formatMixedLineDiscountNote(summary: LineDiscountSummary): string {
  const { pricedLineCount, discountedLineCount, distinctNonZeroPercents } =
    summary;
  const pctLabel =
    distinctNonZeroPercents.length === 1
      ? `${formatSummaryPercent(distinctNonZeroPercents[0])}%`
      : distinctNonZeroPercents.map(formatSummaryPercent).join("%, ") + "%";
  return `Current per-line discounts: ${discountedLineCount} of ${pricedLineCount} lines discounted (${pctLabel}). Enter a % below to set uniformly on every line, or click Remove discount to clear.`;
}

function formatSummaryPercent(percent: number): string {
  const rounded = Math.round(percent * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function quoteDiscountApplyEnabled(input: {
  clearing: boolean;
  hasExistingDiscount: boolean;
  usingAmount: boolean;
  validationOk: boolean;
  percent: number;
  amount: number;
  hasMixedLineDiscounts?: boolean;
  discountMethod?: QuoteDiscountMethod;
}): boolean {
  if (input.clearing) {
    if (
      input.hasMixedLineDiscounts &&
      input.discountMethod === "lines" &&
      !input.usingAmount
    ) {
      return false;
    }
    return input.hasExistingDiscount;
  }
  if (input.usingAmount) {
    return input.validationOk && input.amount > 0;
  }
  return input.validationOk && input.percent > 0;
}

export function validateFixedDiscountAmount(
  amount: number,
  gross: number
): DiscountValidation {
  if (Number.isFinite(amount) && amount < 0) {
    return { ok: false, reason: "Discount cannot be negative." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: "Enter a discount amount greater than 0." };
  }
  if (amount > Math.max(0, gross) + 0.001) {
    return {
      ok: false,
      reason: "Fixed discount cannot be more than the gross subtotal.",
    };
  }
  return { ok: true };
}

export function headerDiscountAmount(subtotal: number, percent: number): number {
  const p = clampDiscountPercent(percent);
  return round2(Math.max(0, Number(subtotal) || 0) * (p / 100));
}

/**
 * Set the same per-product discount % on every line (unit prices stay list/sell).
 */
export function applyPercentToLineDiscounts<T extends PricedLine>(
  lines: T[],
  percent: number
): Array<T & { discountPercent: number }> {
  const p = clampDiscountPercent(percent);
  return lines.map((line) => ({
    ...line,
    discountPercent: p,
  }));
}

/**
 * Lower each unit price so the subtotal falls by `percent`.
 * Leftover paise from rounding is absorbed on the last priced line.
 * Kept for negotiation flows that bake the cut into unit prices.
 */
export function applyPercentToLinePrices<T extends PricedLine>(
  lines: T[],
  percent: number
): T[] {
  const p = clampDiscountPercent(percent);
  const grosses = lines.map((line) =>
    round2(
      Number(line.qty) *
        effectiveUnitPrice(line.unitPrice, line.discountPercent)
    )
  );
  const originalSubtotal = round2(grosses.reduce((sum, gross) => sum + gross, 0));
  const targetSubtotal = round2(originalSubtotal * (1 - p / 100));

  if (p === 0 || originalSubtotal <= 0) {
    return lines.map((line) => ({
      ...line,
      unitPrice: round2(Math.max(0, Number(line.unitPrice) || 0)),
      discountPercent: 0,
    }));
  }

  const next = lines.map((line) => ({ ...line, discountPercent: 0 }));
  const adjustable = next
    .map((_, index) => index)
    .filter((index) => Number(next[index].qty) > 0);

  if (adjustable.length === 0) return next;

  let allocated = 0;
  for (let k = 0; k < adjustable.length; k++) {
    const index = adjustable[k];
    const qty = Number(next[index].qty);
    const isLast = k === adjustable.length - 1;
    const lineTotal = isLast
      ? round2(Math.max(0, targetSubtotal - allocated))
      : round2(targetSubtotal * (grosses[index] / originalSubtotal));
    if (!isLast) allocated = round2(allocated + lineTotal);
    next[index] = {
      ...next[index],
      unitPrice: round2(Math.max(0, lineTotal / qty)),
      discountPercent: 0,
    };
  }

  const newSubtotal = lineSubtotal(next);
  const leftover = round2(targetSubtotal - newSubtotal);
  if (leftover === 0) return next;

  const index = adjustable[adjustable.length - 1];
  const qty = Number(next[index].qty);
  const candidate = round2(Math.max(0, Number(next[index].unitPrice) + leftover / qty));
  const trial = next.map((line, i) =>
    i === index ? { ...line, unitPrice: candidate } : line
  );
  const trialSubtotal = lineSubtotal(trial);
  return Math.abs(trialSubtotal - targetSubtotal) <= Math.abs(newSubtotal - targetSubtotal)
    ? trial
    : next;
}

/** Shared per-product % when every line matches; otherwise null. */
export function uniformLineDiscountPercent(
  lines: Array<{ discountPercent?: number | null }>
): number | null {
  if (lines.length === 0) return null;
  const first = clampDiscountPercent(lines[0].discountPercent ?? 0);
  for (const line of lines) {
    if (clampDiscountPercent(line.discountPercent ?? 0) !== first) return null;
  }
  return first > 0 ? first : null;
}

/**
 * Resolve header + line percents for the discount dialog Apply/Clear action.
 * Methods are mutually exclusive: only one scope receives the percent; the
 * other is always cleared. Percent 0 clears both.
 */
export function resolveDiscountApplication(
  percent: number,
  methods: QuoteDiscountMethods
): { headerPercent: number; linePercent: number } {
  const nextPercent = clampDiscountPercent(percent);
  if (nextPercent <= 0) {
    return { headerPercent: 0, linePercent: 0 };
  }
  if (methods.method === "lines") {
    return { headerPercent: 0, linePercent: nextPercent };
  }
  return { headerPercent: nextPercent, linePercent: 0 };
}

/** Preview subtotal after applying an exclusive discount scope. */
export function previewDiscountedSubtotal(
  lines: PricedLine[],
  percent: number,
  methods: QuoteDiscountMethods
): number {
  const { headerPercent, linePercent } = resolveDiscountApplication(
    percent,
    methods
  );
  const afterLines = lineSubtotal(
    applyPercentToLineDiscounts(
      lines.map((line) => ({ ...line, discountPercent: 0 })),
      linePercent
    )
  );
  return round2(
    Math.max(0, afterLines - headerDiscountAmount(afterLines, headerPercent))
  );
}

export type DiscountValidation = {
  ok: boolean;
  reason?: string;
};

/**
 * Guard stacked / excessive discounts: max 100% and non-negative subtotal.
 */
export function validateDiscountApplication(input: {
  percent: number;
  methods: QuoteDiscountMethods;
  lines: PricedLine[];
}): DiscountValidation {
  const raw = Number(input.percent);
  if (Number.isFinite(raw) && raw < 0) {
    return { ok: false, reason: "Discount cannot be negative." };
  }
  if (Number.isFinite(raw) && raw > 100) {
    return {
      ok: false,
      reason: "Discount cannot exceed 100%.",
    };
  }
  const nextPercent = clampDiscountPercent(input.percent);
  if (nextPercent <= 0) return { ok: true };

  const finalSubtotal = previewDiscountedSubtotal(
    input.lines,
    nextPercent,
    input.methods
  );
  if (finalSubtotal < 0) {
    return {
      ok: false,
      reason: "Discount would make the subtotal negative.",
    };
  }
  return { ok: true };
}
