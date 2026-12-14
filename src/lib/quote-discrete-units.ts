const DISCRETE_UNITS = new Set([
  "pcs",
  "pc",
  "piece",
  "pieces",
  "nos",
  "no",
  "set",
  "sets",
  "unit",
  "units",
  "box",
  "boxes",
  "pack",
  "packs",
  "pair",
  "pairs",
  "each",
  "ea",
]);

const CONTINUOUS_UNITS = new Set([
  "m",
  "mtr",
  "meter",
  "meters",
  "metre",
  "metres",
  "cm",
  "mm",
  "ft",
  "feet",
  "in",
  "inch",
  "inches",
  "kg",
  "g",
  "gm",
  "gram",
  "grams",
  "l",
  "ltr",
  "litre",
  "liter",
  "liters",
  "litres",
  "ml",
  "sqft",
  "sqm",
  "hr",
  "hrs",
  "hour",
  "hours",
  "day",
  "days",
]);

export function normalizeUnitForDiscreteCheck(unit: string | null | undefined): string {
  return String(unit || "")
    .trim()
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, "");
}

export function isDiscreteUnit(unit: string | null | undefined): boolean {
  const normalized = normalizeUnitForDiscreteCheck(unit);
  if (!normalized) return true;
  if (CONTINUOUS_UNITS.has(normalized)) return false;
  if (DISCRETE_UNITS.has(normalized)) return true;
  return false;
}

export function isFractionalQuantity(qty: number | null | undefined): boolean {
  if (typeof qty !== "number" || !Number.isFinite(qty)) return false;
  return Math.abs(qty - Math.round(qty)) > 1e-6;
}

export function hasFractionalDiscreteQuantity(
  qty: number | null | undefined,
  unit: string | null | undefined
): boolean {
  return isDiscreteUnit(unit) && isFractionalQuantity(qty);
}

export type FractionalDiscreteLine = {
  lineIndex: number;
  lineLabel: string;
  qty: number;
  unit: string;
};

export function collectFractionalDiscreteLines(
  lines: Array<{ name?: string | null; qty?: number | null; unit?: string | null }>
): FractionalDiscreteLine[] {
  const found: FractionalDiscreteLine[] = [];
  lines.forEach((line, index) => {
    const qty = Number(line.qty);
    if (!hasFractionalDiscreteQuantity(qty, line.unit)) return;
    const unit = String(line.unit || "pcs").trim() || "pcs";
    found.push({
      lineIndex: index,
      lineLabel: line.name?.trim() || `Line ${index + 1}`,
      qty,
      unit,
    });
  });
  return found;
}