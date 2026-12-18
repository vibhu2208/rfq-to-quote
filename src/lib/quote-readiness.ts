import { isHsnMissingOrInvalid } from "@/lib/hsn";
import {
  BUYER_GSTIN_MATCHES_SELLER_MESSAGE,
  isBuyerGstinSameAsSeller,
} from "@/lib/quote-buyer-gstin";
import { buyerRequiredGaps } from "@/lib/quote-buyer-required";
import { normalizeQuoteUnit } from "@/lib/quote-format";

import { collectFractionalDiscreteLines } from "@/lib/quote-discrete-units";
import { validateQuoteValidity } from "@/lib/quote-commercial";

export type ReadinessFix =
  | "buyer"
  | "price"
  | "hsn"
  | "warranty"
  | "stock"
  | "terms"
  | "rfq"
  | "qty";

export type ReadinessGap = {
  id: string;
  message: string;
  fix: ReadinessFix;
  lineIndex?: number;
};

export type ReadinessLine = {
  name?: string;
  unitPrice: number;
  hsnCode?: string | null;
  warrantyQty?: number | null;
  productId?: string | null;
  customItem?: boolean;
  qty?: number;
  unit?: string;
};

export type RfqCoverageItem = {
  lineNumber?: number;
  description: string;
  quantity: number;
  unit: string;
};

function normName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function unitsDiffer(a?: string | null, b?: string | null) {
  const left = normalizeQuoteUnit(a || "pcs");
  const right = normalizeQuoteUnit(b || "pcs");
  return left !== right;
}

const LINE_GAP_PREFIX_RE = /^Line \d+:\s/i;

/** Prefix per-line checklist messages with a 1-based line number. */
function formatLineGapMessage(lineNumber: number, message: string): string {
  if (LINE_GAP_PREFIX_RE.test(message.trim())) return message;
  return `Line ${lineNumber}: ${message}`;
}

function lineCoversRfqItem(
  line: ReadinessLine,
  item: RfqCoverageItem
): boolean {
  const lineName = normName(line.name || "");
  const itemName = normName(item.description || "");
  if (!lineName || !itemName) return false;
  return lineName.includes(itemName) || itemName.includes(lineName);
}

export function collectReadinessGaps(input: {
  buyerCompany?: string | null;
  buyerAddress?: string | null;
  buyerState?: string | null;
  buyerGstin?: string | null;
  sellerGstin?: string | null;
  validityMissing?: boolean;
  /** Parsed validity field — when set, invalid non-empty values block ready-to-send. */
  validity?: string;
  lines: ReadinessLine[];
  warrantyAsked?: boolean;
  /** productId → quantity available to quote. Missing ids are unknown, not out of stock. */
  stockByProductId?: Record<string, number | undefined>;
  termsMissing?: boolean;
  rfqItems?: RfqCoverageItem[];
}): ReadinessGap[] {
  const gaps: ReadinessGap[] = [];
  const buyerFields = buyerRequiredGaps({
    buyerCompany: input.buyerCompany,
    buyerAddress: input.buyerAddress,
    buyerState: input.buyerState,
  });
  for (const field of buyerFields) {
    gaps.push({
      id: `buyer-${field.replace(/\s+/g, "-")}`,
      message: `Buyer details incomplete (${field})`,
      fix: "buyer",
    });
  }

  if (isBuyerGstinSameAsSeller(input.buyerGstin, input.sellerGstin)) {
    gaps.push({
      id: "buyer-gstin-matches-seller",
      message: BUYER_GSTIN_MATCHES_SELLER_MESSAGE,
      fix: "buyer",
    });
  }

  input.lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const name = line.name?.trim() || `Line ${lineNumber}`;
    if (!(Number(line.unitPrice) > 0)) {
      gaps.push({
        id: `price-${index}`,
        message: formatLineGapMessage(
          lineNumber,
          `${name} has no sell price`
        ),
        fix: "price",
        lineIndex: index,
      });
    }
    if (isHsnMissingOrInvalid(line.hsnCode)) {
      gaps.push({
        id: `hsn-${index}`,
        message: formatLineGapMessage(
          lineNumber,
          `${name} is missing a valid HSN`
        ),
        fix: "hsn",
        lineIndex: index,
      });
    }
    const stock =
      line.productId && input.stockByProductId
        ? input.stockByProductId[line.productId]
        : undefined;
    const lineQty = Number(line.qty);
    if (
      line.productId &&
      stock != null &&
      Number.isFinite(lineQty) &&
      lineQty > 0 &&
      lineQty > stock
    ) {
      gaps.push({
        id: `stock-${index}`,
        message: formatLineGapMessage(
          lineNumber,
          `${name} exceeds available stock (${stock} on hand)`
        ),
        fix: "stock",
        lineIndex: index,
      });
    } else if (line.productId && stock != null && stock <= 0 && lineQty > 0) {
      gaps.push({
        id: `stock-${index}`,
        message: formatLineGapMessage(lineNumber, `${name} is out of stock`),
        fix: "stock",
        lineIndex: index,
      });
    }
    if (input.warrantyAsked && !(Number(line.warrantyQty) > 0)) {
      gaps.push({
        id: `warranty-${index}`,
        message: formatLineGapMessage(
          lineNumber,
          `${name} has no warranty, and the RFQ asked for one`
        ),
        fix: "warranty",
        lineIndex: index,
      });
    }
  });

  if (input.termsMissing) {
    gaps.push({
      id: "terms",
      message: "Delivery was asked in the RFQ and is not specified",
      fix: "terms",
    });
  }

  const validityText = (input.validity ?? "").trim();
  if (!validityText) {
    if (input.validityMissing) {
      gaps.push({
        id: "validity",
        message: "Quote validity is not specified",
        fix: "terms",
      });
    }
  } else {
    const validityError = validateQuoteValidity(validityText);
    if (validityError) {
      gaps.push({
        id: "validity-invalid",
        message: validityError,
        fix: "terms",
      });
    }
  }

  const rfqItems = input.rfqItems ?? [];
  if (rfqItems.length > 0) {
    const uncovered = rfqItems.filter(
      (item) => !input.lines.some((line) => lineCoversRfqItem(line, item))
    );
    for (const item of uncovered) {
      const label = item.description.trim() || `Line ${item.lineNumber ?? "?"}`;
      gaps.push({
        id: `rfq-missing-${item.lineNumber ?? label}`,
        message: `RFQ item not on quote: ${label}`,
        fix: "rfq",
      });
    }

    input.lines.forEach((line, index) => {
      const lineNumber = index + 1;
      const name = line.name?.trim() || `Line ${lineNumber}`;
      const match = rfqItems.find((item) => lineCoversRfqItem(line, item));
      if (!match) return;
      const lineQty = Number(line.qty);
      const rfqQty = Number(match.quantity);
      if (
        Number.isFinite(lineQty) &&
        Number.isFinite(rfqQty) &&
        lineQty > 0 &&
        rfqQty > 0 &&
        lineQty !== rfqQty
      ) {
        gaps.push({
          id: `rfq-qty-${index}`,
          message: formatLineGapMessage(
            lineNumber,
            `${name} qty ${lineQty} does not match RFQ (${rfqQty})`
          ),
          fix: "rfq",
          lineIndex: index,
        });
      }
      if (unitsDiffer(line.unit, match.unit)) {
        gaps.push({
          id: `rfq-unit-${index}`,
          message: formatLineGapMessage(
            lineNumber,
            `${name} unit (${line.unit || "pcs"}) does not match RFQ (${match.unit || "pcs"})`
          ),
          fix: "rfq",
          lineIndex: index,
        });
      }
    });
  }

  for (const row of collectFractionalDiscreteLines(input.lines)) {
    gaps.push({
      id: `fractional-discrete-qty-${row.lineIndex}`,
      message: formatLineGapMessage(
        row.lineIndex + 1,
        `${row.lineLabel} has fractional quantity ${row.qty} ${row.unit} on a count unit`
      ),
      fix: "qty",
      lineIndex: row.lineIndex,
    });
  }

  return gaps;
}

/** Gaps that cannot be waived in the ready-to-send dialog (export/send still gated separately). */
export function isNonWaivableReadinessGap(gap: ReadinessGap): boolean {
  if (gap.id === "validity" || gap.id === "validity-invalid") return true;
  if (gap.id === "buyer-gstin-matches-seller") return true;
  if (gap.id.startsWith("buyer-")) return true;
  return false;
}

export function waiveableReadinessGaps(gaps: ReadinessGap[]): ReadinessGap[] {
  return gaps.filter((gap) => !isNonWaivableReadinessGap(gap));
}

/** User-facing notice when export/print/send is blocked by readiness gaps. */
export function formatExportReadinessBlockedNotice(input: {
  blockingGaps: ReadinessGap[];
  missingBuyerGaps: string[];
}): string {
  const { blockingGaps, missingBuyerGaps } = input;
  const invalidValidity = blockingGaps.find((gap) => gap.id === "validity-invalid");
  if (invalidValidity) {
    return invalidValidity.message;
  }
  if (blockingGaps.some((gap) => gap.id === "validity")) {
    return "Quote validity is required before this quote is ready to send.";
  }
  if (blockingGaps.some((gap) => gap.id === "buyer-gstin-matches-seller")) {
    return BUYER_GSTIN_MATCHES_SELLER_MESSAGE;
  }
  let notice =
    "Resolve the ready-to-send checklist, or acknowledge the gaps to continue.";
  if (missingBuyerGaps.length > 0) {
    notice += ` Still required for the PDF: ${missingBuyerGaps.join(", ")}.`;
  }
  return notice;
}