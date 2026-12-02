import { extractRfqItems } from "@/lib/rfq-items";
import { parseStoredProductSelections } from "@/lib/convert-quote-auto-bind";
import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";

type RfqForStoredConvert = {
  parsedSpecs: unknown;
  rawText?: string | null;
  productSelections?: unknown;
};

/**
 * When the workspace (or a prior convert) already saved line picks on the RFQ,
 * build explicit convert lines without running catalog hybrid match again.
 */
export function tryConvertLinesFromStoredSelections(
  rfq: RfqForStoredConvert
): QuoteFromRfqLine[] | null {
  const specs = rfq.parsedSpecs as Record<string, unknown> | null;
  const rawText = typeof rfq.rawText === "string" ? rfq.rawText : "";
  const requirements = extractRfqItems(specs, rawText || undefined);
  if (requirements.length === 0) return null;

  const stored = parseStoredProductSelections(rfq.productSelections);
  if (!stored) return null;

  const lineSelection: Record<number, string> = {};
  for (const [key, productId] of Object.entries(stored.lineSelection ?? {})) {
    const line = Number(key);
    if (Number.isFinite(line) && productId?.trim()) {
      lineSelection[line] = productId.trim();
    }
  }

  const lines: QuoteFromRfqLine[] = [];
  for (const req of requirements) {
    const selectedId = lineSelection[req.lineNumber];
    if (selectedId) {
      const qty = req.quantity > 0 ? req.quantity : 1;
      const unitPrice =
        req.unitPrice != null && req.unitPrice > 0 ? req.unitPrice : undefined;
      lines.push({
        productId: selectedId,
        rfqLineId: req.lineNumber,
        qty,
        aliasName: req.description,
        unit: req.unit,
        unitPrice,
      });
      continue;
    }

    const source = stored.selectionSource?.[String(req.lineNumber)];
    if (source === "manual") {
      const qty = req.quantity > 0 ? req.quantity : 1;
      lines.push({
        productId: null,
        rfqLineId: req.lineNumber,
        qty,
        aliasName: req.description,
        unit: req.unit,
        customLine: true,
        unitPrice:
          req.unitPrice != null && req.unitPrice > 0 ? req.unitPrice : undefined,
      });
      continue;
    }

    return null;
  }

  for (const extra of stored.extras ?? []) {
    if (extra.lineNumber == null || !extra.product?.id) continue;
    const lineNum = extra.lineNumber;
    if (lines.some((l) => l.rfqLineId === lineNum)) continue;
    lines.push({
      productId: extra.product.id,
      rfqLineId: lineNum,
      qty: 1,
      aliasName: extra.product.name || "Extra line",
    });
  }

  return lines.length > 0 ? lines : null;
}

export type PartialStoredConvertLines = {
  lines: QuoteFromRfqLine[];
  missingLineIds: number[];
};

/** Saved picks for some lines; caller can match only {@link missingLineIds}. */
export function partialConvertLinesFromStoredSelections(
  rfq: RfqForStoredConvert
): PartialStoredConvertLines | null {
  const specs = rfq.parsedSpecs as Record<string, unknown> | null;
  const rawText = typeof rfq.rawText === "string" ? rfq.rawText : "";
  const requirements = extractRfqItems(specs, rawText || undefined);
  if (requirements.length === 0) return null;

  const stored = parseStoredProductSelections(rfq.productSelections);
  if (!stored) return null;

  const lineSelection: Record<number, string> = {};
  for (const [key, productId] of Object.entries(stored.lineSelection ?? {})) {
    const line = Number(key);
    if (Number.isFinite(line) && productId?.trim()) {
      lineSelection[line] = productId.trim();
    }
  }

  const lines: QuoteFromRfqLine[] = [];
  const missingLineIds: number[] = [];

  for (const req of requirements) {
    const selectedId = lineSelection[req.lineNumber];
    if (selectedId) {
      const qty = req.quantity > 0 ? req.quantity : 1;
      lines.push({
        productId: selectedId,
        rfqLineId: req.lineNumber,
        qty,
        aliasName: req.description,
        unit: req.unit,
        unitPrice:
          req.unitPrice != null && req.unitPrice > 0 ? req.unitPrice : undefined,
      });
      continue;
    }

    const source = stored.selectionSource?.[String(req.lineNumber)];
    if (source === "manual") {
      const qty = req.quantity > 0 ? req.quantity : 1;
      lines.push({
        productId: null,
        rfqLineId: req.lineNumber,
        qty,
        aliasName: req.description,
        unit: req.unit,
        customLine: true,
        unitPrice:
          req.unitPrice != null && req.unitPrice > 0 ? req.unitPrice : undefined,
      });
      continue;
    }

    missingLineIds.push(req.lineNumber);
  }

  if (lines.length === 0 && missingLineIds.length > 0) return null;
  if (missingLineIds.length === 0) {
    return { lines, missingLineIds: [] };
  }
  return { lines, missingLineIds };
}