import type { LineSelectionSource } from "@/lib/rfq-line-selection";

export type ProductSelectionsPayload = {
  lineSelection: Record<string, string>;
  selectionSource: Record<string, LineSelectionSource>;
  lineVendorSelection: Record<string, string>;
  selectedIds: string[];
  extras: Array<{
    lineNumber?: number;
    product: { id: string; name?: string };
  }>;
  addedLines: Array<{
    lineNumber: number;
    description: string;
    quantity: number;
    unit: string;
  }>;
  /** Lines with no catalog pick (user cleared selection). */
  clearedLineNumbers?: number[];
};

type ProductMatch = {
  product: { id: string; name?: string };
  matchedTokens: string[];
};

export function buildRfqProductSelectionsPayload(input: {
  lineSelection: Record<number, string>;
  selectionSource: Record<number, LineSelectionSource>;
  lineVendorSelection: Record<number, string>;
  selectedIds: Iterable<string>;
  extraMatchesByLine: Record<number, ProductMatch[]>;
  matches: ProductMatch[];
  addedLines: Array<{
    lineNumber: number;
    description: string;
    quantity: number;
    unit: string;
  }>;
  clearedLineNumbers?: Iterable<number>;
}): ProductSelectionsPayload {
  const lineSelectionPayload: Record<string, string> = {};
  for (const [line, productId] of Object.entries(input.lineSelection)) {
    lineSelectionPayload[String(line)] = productId;
  }

  const lineVendorPayload: Record<string, string> = {};
  for (const [line, vendorId] of Object.entries(input.lineVendorSelection)) {
    lineVendorPayload[String(line)] = vendorId;
  }

  const extras: ProductSelectionsPayload["extras"] = [];
  for (const [lineStr, matchesForLine] of Object.entries(input.extraMatchesByLine)) {
    const lineNumber = Number(lineStr);
    for (const m of matchesForLine) {
      extras.push({ lineNumber, product: m.product });
    }
  }
  for (const m of input.matches) {
    if (m.matchedTokens.includes("picked") || m.matchedTokens.includes("saved")) {
      const already = extras.some(
        (e) => e.product.id === m.product.id && e.lineNumber == null
      );
      const inLine = extras.some((e) => e.product.id === m.product.id);
      if (!already && !inLine) {
        extras.push({ product: m.product });
      }
    }
  }

  const selectionSourcePayload: Record<string, LineSelectionSource> = {};
  for (const [line, src] of Object.entries(input.selectionSource)) {
    if (lineSelectionPayload[String(line)]) {
      selectionSourcePayload[String(line)] = src;
    }
  }

  return {
    lineSelection: lineSelectionPayload,
    selectionSource: selectionSourcePayload,
    lineVendorSelection: lineVendorPayload,
    selectedIds: [...input.selectedIds],
    extras,
    addedLines: input.addedLines.map((line) => ({
      lineNumber: line.lineNumber,
      description: line.description.slice(0, 300),
      quantity: line.quantity,
      unit: line.unit,
    })),
    clearedLineNumbers: [...(input.clearedLineNumbers ?? [])]
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b),
  };
}