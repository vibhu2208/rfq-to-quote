/** Client + server validation for quote footer "Other tax" label vs amount. */

export function quoteOtherTaxLabelError(
  otherTaxAmount: number,
  otherTaxLabel: string | null | undefined
): string | null {
  const amount = Number(otherTaxAmount) || 0;
  if (amount <= 0) return null;
  const label = String(otherTaxLabel ?? "").trim();
  if (!label) {
    return "Enter a label for other tax (for example TCS) when the amount is greater than zero.";
  }
  return null;
}

export function quoteOtherTaxBlocksSave(
  otherTaxAmount: number,
  otherTaxLabel: string | null | undefined
): boolean {
  return quoteOtherTaxLabelError(otherTaxAmount, otherTaxLabel) != null;
}