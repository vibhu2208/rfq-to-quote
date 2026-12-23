import { round2 } from "@/lib/accounting/money";
import { effectiveUnitPrice, preTaxUnitPrice } from "@/lib/quote-discount";

export type MarkupLine = {
  qty: number;
  unitPrice: number;
  taxRate?: number;
  taxInclusive?: boolean;
  costPrice?: number | null;
};

export type MarkupBaseOptions = {
  /** When true, lines with no cost use the current sell price as the base. */
  allowSellFallback?: boolean;
};

/**
 * Vendor cost is the markup base.
 * Missing cost stays missing (null) unless the user explicitly allows sell fallback.
 * A stored cost of 0 is a real zero, not a missing cost.
 */
export function markupBasePrice(
  line: MarkupLine,
  opts?: MarkupBaseOptions
): number | null {
  if (line.costPrice != null && Number.isFinite(Number(line.costPrice))) {
    const cost = Number(line.costPrice);
    if (cost > 0) return cost;
    if (cost === 0) return 0;
  }
  if (opts?.allowSellFallback) {
    return Math.max(0, Number(line.unitPrice) || 0);
  }
  return null;
}

export function lineHasCost(line: MarkupLine): boolean {
  return line.costPrice != null && Number(line.costPrice) > 0;
}

/** Tax-exclusive margin. Missing cost is not treated as ₹0. */
export function lineMargin(
  sell: number,
  cost: number | null | undefined
): { missing: true } | { missing: false; amount: number; percent: number | null } {
  if (cost == null || !Number.isFinite(Number(cost)) || Number(cost) <= 0) {
    return { missing: true };
  }
  const amount = round2(Number(sell) - Number(cost));
  const percent = Number(sell) > 0 ? round2((amount / Number(sell)) * 100) : null;
  return { missing: false, amount, percent };
}

export type MarginLine = MarkupLine & { discountPercent?: number | null };

/** Per-line margin from net (post line-discount) sell vs vendor cost. */
export function lineMarginNet(
  unitPrice: number,
  discountPercent: number | null | undefined,
  cost: number | null | undefined
): ReturnType<typeof lineMargin> {
  return lineMargin(
    effectiveUnitPrice(unitPrice, discountPercent),
    cost
  );
}

/**
 * Quote-level margin vs cost: net sell minus cost, counting only lines with vendor cost.
 * Lines without cost are excluded (unknown cost is not counted as 100% margin).
 * Optional whole-quote header discount is allocated proportionally to costed net subtotal.
 */
export function quoteMarginVsCost(
  lines: MarginLine[],
  headerDiscountAmount = 0
): number {
  let rawMargin = 0;
  let costedNetSubtotal = 0;
  let totalNetSubtotal = 0;

  for (const line of lines) {
    const qty = Number(line.qty);
    if (!(qty > 0)) continue;
    const netUnit = effectiveUnitPrice(
      preTaxUnitPrice({ ...line, taxRate: line.taxRate ?? 0 }, true),
      line.discountPercent
    );
    const lineNet = round2(qty * netUnit);
    totalNetSubtotal = round2(totalNetSubtotal + lineNet);

    if (line.costPrice == null || Number(line.costPrice) <= 0) continue;
    const cost = Number(line.costPrice);
    costedNetSubtotal = round2(costedNetSubtotal + lineNet);
    rawMargin = round2(rawMargin + round2(qty * (netUnit - cost)));
  }

  const discount = Number(headerDiscountAmount) || 0;
  if (
    discount > 0 &&
    totalNetSubtotal > 0 &&
    costedNetSubtotal > 0
  ) {
    const allocatedDiscount = round2(
      discount * (costedNetSubtotal / totalNetSubtotal)
    );
    return round2(rawMargin - allocatedDiscount);
  }

  return round2(rawMargin);
}

export function clampMarkupPercent(percent: number): number {
  const p = Number(percent);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(1000, p);
}

export function headerMarkupAmount(baseSubtotal: number, percent: number): number {
  const p = clampMarkupPercent(percent);
  return round2(Math.max(0, Number(baseSubtotal) || 0) * (p / 100));
}

/**
 * Markup amount shown after applying trader markup — same formula as
 * {@link QuoteMarkupDialog} preview (`costSubtotal × percent`), not quote
 * margin which can include unrelated sell on uncosted lines when conflated.
 */
export function quoteAppliedMarkupAmount(
  lines: MarkupLine[],
  appliedMarkupPercent: number
): number {
  const p = clampMarkupPercent(appliedMarkupPercent);
  if (p <= 0) return 0;
  return headerMarkupAmount(costSubtotal(lines), p);
}

/** Markup built into unit prices on lines with vendor cost only. */
export function quoteMarkupAmountOnCostedLines(lines: MarkupLine[]): number {
  let sum = 0;
  for (const line of lines) {
    const qty = Number(line.qty);
    if (!(qty > 0)) continue;
    const base = markupBasePrice(line);
    if (base == null || !(base > 0)) continue;
    const sell = Number(line.unitPrice) || 0;
    sum = round2(sum + round2(qty * (sell - base)));
  }
  return round2(sum);
}

export function markedUpUnitPrice(base: number, percent: number): number {
  const p = clampMarkupPercent(percent);
  return round2(Math.max(0, Number(base) || 0) * (1 + p / 100));
}

/**
 * Raise each unit (sell) price by `percent` over vendor cost.
 * Lines with no cost are left unchanged unless `allowSellFallback` is set.
 * Leftover paise from rounding is absorbed on the last priced line.
 */
export function applyMarkupPercentToLines<T extends MarkupLine>(
  lines: T[],
  percent: number,
  opts?: MarkupBaseOptions
): T[] {
  const preTax = lines.map((line) => ({
    ...line,
    unitPrice: preTaxUnitPrice({ ...line, taxRate: line.taxRate ?? 0 }, true),
  }));
  return markupPreTaxLines(preTax, percent, opts).map((line, i) => {
    const original = lines[i];
    if (!original.taxInclusive) return line;
    // Untouched lines keep the typed price exactly; changed ones get GST back.
    if (line.unitPrice === preTax[i].unitPrice) return original;
    return {
      ...line,
      unitPrice: round2((line.unitPrice * (100 + (original.taxRate ?? 0))) / 100),
    };
  });
}

function markupPreTaxLines<T extends MarkupLine>(
  lines: T[],
  percent: number,
  opts?: MarkupBaseOptions
): T[] {
  const p = clampMarkupPercent(percent);
  const bases = lines.map((line) => markupBasePrice(line, opts));
  const baseGrosses = lines.map((line, i) => {
    const base = bases[i];
    if (base == null) return 0;
    return round2(Number(line.qty) * base);
  });
  const baseSubtotal = round2(baseGrosses.reduce((sum, gross) => sum + gross, 0));
  const targetSubtotal = round2(baseSubtotal * (1 + p / 100));

  if (p === 0 || baseSubtotal <= 0) {
    return lines.map((line, i) => ({
      ...line,
      unitPrice: bases[i] == null ? line.unitPrice : round2(bases[i]!),
    }));
  }

  const next = lines.map((line) => ({ ...line }));
  const adjustable = next
    .map((_, index) => index)
    .filter(
      (index) =>
        Number(next[index].qty) > 0 && bases[index] != null && bases[index]! > 0
    );

  if (adjustable.length === 0) return next;

  let allocated = 0;
  for (let k = 0; k < adjustable.length; k++) {
    const index = adjustable[k];
    const qty = Number(next[index].qty);
    const isLast = k === adjustable.length - 1;
    const lineTotal = isLast
      ? round2(Math.max(0, targetSubtotal - allocated))
      : round2(targetSubtotal * (baseGrosses[index] / baseSubtotal));
    if (!isLast) allocated = round2(allocated + lineTotal);
    next[index] = {
      ...next[index],
      unitPrice: round2(Math.max(0, lineTotal / qty)),
    };
  }

  const adjustableTotal = (rows: T[]) =>
    round2(
      adjustable.reduce(
        (sum, index) =>
          sum + round2(Number(rows[index].qty) * Number(rows[index].unitPrice)),
        0
      )
    );
  // Only costed lines are in the target. Uncosted sell prices stay put and
  // must not be treated as leftover to claw back from a marked-up line.
  const newSubtotal = adjustableTotal(next);
  const leftover = round2(targetSubtotal - newSubtotal);
  if (leftover === 0) return next;

  const index = adjustable[adjustable.length - 1];
  const qty = Number(next[index].qty);
  const candidate = round2(
    Math.max(0, Number(next[index].unitPrice) + leftover / qty)
  );
  const trial = next.map((line, i) =>
    i === index ? { ...line, unitPrice: candidate } : line
  );
  const trialSubtotal = adjustableTotal(trial);
  return Math.abs(trialSubtotal - targetSubtotal) <=
    Math.abs(newSubtotal - targetSubtotal)
    ? trial
    : next;
}

/** Sum of real vendor costs only. Missing cost is skipped, not replaced with sell. */
/** Sell prices keyed by line id before any trader markup was applied this session. */
export function snapshotPreMarkupSellPrices(
  lines: Array<{ key: string; unitPrice: number }>
): Record<string, number> {
  return Object.fromEntries(
    lines.map((line) => [line.key, round2(Number(line.unitPrice) || 0)])
  );
}

/** Restore sell prices after clearing markup; without a snapshot, lines are unchanged. */
export function restoreSellPricesAfterMarkup<T extends { key: string; unitPrice: number }>(
  lines: T[],
  preMarkupSellByKey: Record<string, number> | null | undefined
): T[] {
  if (!preMarkupSellByKey) return lines;
  return lines.map((line) => ({
    ...line,
    unitPrice: round2(
      preMarkupSellByKey[line.key] ??
        (Number(line.unitPrice) || 0)
    ),
  }));
}

export function costSubtotal(lines: MarkupLine[]): number {
  return round2(
    lines.reduce((sum, line) => {
      const base = markupBasePrice(line);
      const qty = Number(line.qty);
      if (base == null || !(qty > 0) || !(base > 0)) return sum;
      return sum + round2(qty * base);
    }, 0)
  );
}
