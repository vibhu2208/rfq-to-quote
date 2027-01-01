"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchInventoryBalancesMap,
  rfqKeys,
  stableSortedProductIdsKey,
} from "@/lib/rfq/query";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Copy,
  Download,
  Eye,
  Mail,
  MessageCircle,
  Minus,
  Percent,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Undo2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import {
  calculateQuoteTotals,
  describeGstAuto,
  hasManualMoneyOverride,
  stripAdjustmentAmountOverrides,
  type ManualOverrides,
} from "@/lib/tax";
import {
  clampQuoteUnitPrice,
  formatMoney,
  MAX_QUOTE_UNIT_PRICE,
} from "@/lib/accounting/money";
import { catalogBindingLooksMismatched } from "@/lib/product-match";
import {
  displayStoredQuoteLineDescription,
  hydrateQuoteEditorCatalogBinding,
} from "@/lib/quote-line-catalog-bind";
import { INDIAN_STATES } from "@/lib/states";
import {
  resolveQuoteSendDefaults,
  type QuoteSendChannel,
  type QuoteSendDefaults,
} from "@/lib/quote-send-defaults";
import {
  QuotePreviewModal,
  type PreviewSection,
  type QuotePreviewCompany,
} from "@/components/quote-preview";
import {
  QUOTE_CLOSING,
  DEFAULT_QUOTE_UNIT,
  formatQuoteInstant,
  normalizeQuoteUnit,
  quoteIntro,
  quoteUnitOptions,
  todayQuoteDateIso,
} from "@/lib/quote-format";
import {
  ClientCompanyField,
  contactFieldsFromClient,
  type ClientContactHit,
  type ClientHit,
} from "@/components/client-company-field";
import { buyerRequiredGaps } from "@/lib/quote-buyer-required";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import { persistedQuoteLineIdFromKey } from "@/lib/quote-line-id";
import {
  downloadQuotePdf,
  openPrintWindow,
  PRINT_BLOCKED_MESSAGE,
  printQuotePdf,
} from "@/lib/quote-pdf-client";
import { quotePdfVersionMs } from "@/lib/quote-pdf-version";
import { confirmZeroPricedExport } from "@/lib/quote-zero-price";
import { QuoteAttachmentsDialog } from "@/components/quote-attachments-dialog";
import { QuoteCalculator } from "@/components/quote-calculator";
import { QuoteRemarksButton } from "@/components/quote-remarks-button";
import { CalcMoneyInput } from "@/components/calc-money-input";
import {
  QUOTE_LINE_ZERO_PRICE_WARNING,
  quoteLineDiscountDraftError,
  quoteLineInlineErrorAfterCommit,
  resolveQuoteLineDiscountInput,
  resolveQuoteLineQtyInput,
  sanitizeQuoteLineDiscountDraft,
  sanitizeQuoteLineQtyDraft,
} from "@/lib/quote-line-field-validation";
import { hasFractionalDiscreteQuantity } from "@/lib/quote-discrete-units";
import { useToast } from "@/components/app-toast";
import { QuoteDiscountDialog } from "@/components/quote-discount-dialog";
import { QuoteMarkupDialog } from "@/components/quote-markup-dialog";
import {
  QuoteRequirementSidebar,
  type QuoteRequirementContext,
} from "@/components/quote-requirement-sidebar";
import {
  MarketplacePriceStack,
  type MarketplacePriceStackValue,
} from "@/components/marketplace-price-stack";
import {
  CatalogPriceStack,
  catalogPricesFromProduct,
  type CatalogPriceStackValue,
} from "@/components/catalog-price-stack";
import { ProductDetailDialog } from "@/components/product-detail-dialog";
import { QuoteProductPriceContext } from "@/components/quote-product-price-context";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import { catalogProductRefLabel } from "@/lib/master-data";
import { marketplaceQueryFromText } from "@/lib/marketplace/summary";
import {
  applyPercentToLineDiscounts,
  clampDiscountPercent,
  effectiveUnitPrice,
  inferDiscountMethods,
  resolveDiscountApplication,
  uniformLineDiscountPercent,
  validateDiscountApplication,
  type QuoteDiscountMethods,
} from "@/lib/quote-discount";
import {
  applyMarkupPercentToLines,
  lineMarginNet,
  quoteAppliedMarkupAmount,
  quoteMarginVsCost,
  restoreSellPricesAfterMarkup,
  snapshotPreMarkupSellPrices,
} from "@/lib/quote-markup";
import {
  MAX_QUOTE_LINE_QTY,
  MAX_QUOTE_SELL_PRICE,
  quoteAmountBlockReason,
} from "@/lib/quote-amount-limits";
import {
  BUYER_FIELD_FOCUS_ORDER,
  sanitizePhoneInput,
  validateBuyerDetails,
  type BuyerFieldErrors,
} from "@/lib/quote-buyer-fields";
import { hsnFieldError, sanitizeHsnInput } from "@/lib/hsn";
import {
  collectReadinessGaps,
  formatExportReadinessBlockedNotice,
  isNonWaivableReadinessGap,
  waiveableReadinessGaps,
  type ReadinessGap,
} from "@/lib/quote-readiness";
import { QuoteReadinessModal } from "@/components/quote-readiness-modal";
import {
  BUYER_GSTIN_MATCHES_SELLER_MESSAGE,
  buyerGstinFetchLengthHintVisible,
  buyerGstinFormatError,
  buyerGstinStateMismatch,
  buyerStateFromGstin,
  isBuyerGstinSameAsSeller,
} from "@/lib/quote-buyer-gstin";
import {
  applyBuyerDialogDraftToForm,
  patchBuyerDialogDraft,
  snapshotBuyerDialogDraftFromForm,
  type QuoteBuyerDialogDraft,
} from "@/lib/quote-buyer-dialog-draft";
import {
  composeCommercialTerms,
  extractIndianState,
  extractDeliveryAsk,
  extractWarrantyAsk,
  MAX_BUYER_ADDRESS_LENGTH,
  MAX_BUYER_COMPANY_LENGTH,
  MAX_QUOTE_NAME_LENGTH,
  parseCommercialTerms,
  visibleQuoteTerms,
  rfqMentionsWarranty,
  validateQuoteValidity,
  type CommercialTerms,
} from "@/lib/quote-commercial";
import {
  executeQuotePatch,
  QUOTE_AUTOSAVE_DEBOUNCE_MS,
} from "@/lib/quote-patch-save-queue";
import {
  buildQuoteHydrationBaseline,
  buildQuotePatchEnvelope,
  diffQuoteSavePayload,
  reconcileCommercialTermsFromPatchAck,
  reconcileScalarsFromPatchAck,
  shouldIgnoreStaleQuoteSave,
} from "@/lib/quote-save-patch";
import {
  clearQuoteUnloadSaveMarker,
  tryReadQuoteUnloadSaveMarker,
  writeQuoteUnloadSaveMarker,
} from "@/lib/quote-unload-save-marker";
import { shouldAutoCreateNewQuoteDraftFromForm } from "@/lib/quote-should-auto-create-draft";
import {
  commercialTermsWithFocusedInput,
  lineItemsWithFocusedInput,
  liveQuoteTotalsFromLines,
  quoteLineTableBlocksAutosave,
  lineItemsHsnForAutosave,
} from "@/lib/quote-autosave-payload";
import {
  parseProductNonNegativeNumber,
} from "@/lib/products/product-form-validation";
import {
  quoteFooterDraftsFromCharges,
  quoteFooterNumericBlocksAutosave,
  quoteFooterNumericDraftFromNumber,
  quoteFooterNumericFieldError,
  quoteFooterNumericParsedValue,
  type QuoteFooterNumericDrafts,
} from "@/lib/quote-footer-numeric";
import {
  quoteBeforeUnloadGuardStatus,
  shouldQuoteEditorWarnBeforeUnload,
} from "@/lib/quote-before-unload-guard";
import {
  deriveQuoteSaveStatus,
  quoteSaveStatusShowsRetry,
  type QuoteSaveStatus,
} from "@/lib/quote-save-status";
import { gstModeMismatchWarning } from "@/lib/quote-gst-guard";
import {
  grossLineSubtotal,
  preTaxUnitPrice,
  validateFixedDiscountAmount,
} from "@/lib/quote-discount";
import {
  clampWarrantyQty,
  normalizeWarrantyService,
  normalizeWarrantyUnit,
  WARRANTY_SERVICES,
  WARRANTY_UNITS,
  type WarrantyService,
  type WarrantyUnit,
} from "@/lib/quote-warranty";
import {
  cheapestVendorQuote,
  selectedVendorQuote,
  sortVendorQuotes,
  vendorQuotesForQuoteLine,
  vendorQuotesFromMatches,
  type QuoteVendorQuote,
} from "@/lib/quote-line-vendor-cost";
import type { VendorPriceMatch } from "@/lib/vendor-line-price";
import { productCatalogMrpValue } from "@/lib/product-list-display";
import {
  buildCatalogPickLinePatch,
  catalogPickUnitPrice,
  type CatalogPickProduct,
} from "@/lib/quote-catalog-pick";
import { quoteOtherTaxBlocksSave } from "@/lib/quote-other-tax-validation";

type ProductHit = CatalogPickProduct & {
  code: string;
  description: string;
};

type LineItem = {
  key: string;
  productId: string | null;
  catalogName?: string;
  /** Internal catalog SKU code (editor-only; not on preview/PDF/email). */
  catalogCode?: string;
  /** Excel ProductID when present (editor-only). */
  catalogSourceId?: string | null;
  description: string;
  aliasName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  costPrice?: number | null;
  costVendorName?: string;
  discountPercent?: number;
  /** unitPrice already includes GST. */
  taxInclusive?: boolean;
  warrantyQty?: number;
  warrantyUnit?: WarrantyUnit;
  warrantyService?: WarrantyService;
  vendorQuotes?: QuoteVendorQuote[];
  catalogLastPrice?: number | null;
  catalogOfferPrice?: number | null;
  catalogMrp?: number | null;
  taxRate: number;
  hsnCode?: string;
  /** True when the user marked this row as a custom, non-catalog line. */
  customItem?: boolean;
};

function catalogPricesFromLine(line: LineItem): CatalogPriceStackValue | null {
  const prices = catalogPricesFromProduct({
    lastPrice: line.catalogLastPrice,
    offerPrice: line.catalogOfferPrice,
    mrp: productCatalogMrpValue(line.catalogMrp, {
      rejectIfEqualsCost: line.costPrice ?? null,
    }),
    basePrice: line.costPrice ?? undefined,
  });
  if (!prices.lastPrice && !prices.offerPrice && !prices.mrp) return null;
  return prices;
}

function vendorQuoteOptionKey(quote: Pick<QuoteVendorQuote, "vendorId" | "vendorName" | "unitPrice">) {
  return `${quote.vendorId || quote.vendorName}::${quote.unitPrice}`;
}

function vendorQuotesForLine(line: LineItem): QuoteVendorQuote[] {
  if (line.vendorQuotes && line.vendorQuotes.length > 0) {
    return sortVendorQuotes(line.vendorQuotes);
  }
  if (line.costPrice != null && line.costPrice > 0) {
    return [
      {
        vendorId: line.costVendorName || "vendor",
        vendorName: line.costVendorName || "Vendor",
        unitPrice: line.costPrice,
        source: "",
      },
    ];
  }
  return [];
}

function QuoteLineVendorCostCell({
  line,
  selectClassName,
  onChooseCost,
  onUseAsSell,
}: {
  line: LineItem;
  selectClassName: string;
  onChooseCost: (quote: QuoteVendorQuote) => void;
  onUseAsSell: (quote: QuoteVendorQuote) => void;
}) {
  const quotes = vendorQuotesForLine(line);
  if (quotes.length === 0) {
    return <div className="px-0.5 pt-1.5 text-right text-xs text-mid-green">—</div>;
  }
  const selected =
    selectedVendorQuote(quotes, line.costPrice, line.costVendorName) ?? quotes[0];
  const lowest = quotes[0];

  return (
    <div className="space-y-1 px-0.5 pt-0.5">
      <button
        type="button"
        className="block w-full text-right text-sm font-medium tabular-nums text-dark-primary"
        title="Copy this vendor cost into sell price"
        onClick={() => onUseAsSell(selected)}
      >
        {formatMoney(selected.unitPrice)}
      </button>
      {quotes.length === 1 ? (
        <div className="truncate text-[10px] text-mid-green" title={selected.vendorName}>
          {selected.vendorName}
          {selected.source ? ` · ${selected.source}` : ""}
        </div>
      ) : (
        <select
          value={vendorQuoteOptionKey(selected)}
          onChange={(e) => {
            const next = quotes.find((quote) => vendorQuoteOptionKey(quote) === e.target.value);
            if (next) onChooseCost(next);
          }}
          className={selectClassName}
          title={`${quotes.length} vendor quotes for this product`}
        >
          {quotes.map((quote) => (
            <option key={vendorQuoteOptionKey(quote)} value={vendorQuoteOptionKey(quote)}>
              {quote.vendorName} · {formatMoney(quote.unitPrice)}
              {quote.unitPrice === lowest.unitPrice ? " · lowest" : ""}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export type QuoteFormState = {
  id?: string;
  quoteNumber?: string;
  quoteName: string;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin: string;
  withGst: boolean;
  showHsn: boolean;
  showUnit: boolean;
  gstMode: "AUTO" | "CGST_SGST" | "IGST";
  deliveryCharge: number;
  discountPercent: number;
  discountAmount: number;
  otherTaxAmount: number;
  otherTaxLabel: string;
  notes: string;
  quoteDate: string;
  /** Original issuedAt from server — preview date fallback aligned with PDF. */
  issuedAtIso?: string;
  introText: string;
  termsText: string;
  closingText: string;
  status: "DRAFT" | "SENT";
  /** Server version used to detect a save from another tab. */
  version?: number;
  /** ISO timestamp from server; used for optimistic concurrency on PATCH. */
  serverUpdatedAt?: string;
  manualOverrides: ManualOverrides;
  lineItems: LineItem[];
  // override values
  subtotal?: number;
  gstAmount?: number;
  grandTotal?: number;
};

export type QuoteSendContext = {
  rfqChannel: QuoteSendDefaults["rfqChannel"];
  customerEmail?: string;
  customerPhone?: string;
};

type Props = {
  initial?: QuoteFormState;
  sellerState: string;
  company: QuotePreviewCompany;
  sendContext?: QuoteSendContext;
  quoteStatus?: string;
  lastReplyIntent?: string | null;
  rfqId?: string;
  requirementContext?: QuoteRequirementContext | null;
  attachmentCount?: number;
  /** Team-only; saved separately from the quote form. */
  remarks?: string;
  quoteOwnerLabel?: string | null;
};

function newKey() {
  return Math.random().toString(36).slice(2);
}

function matchIndianState(raw?: string | null): string {
  if (!raw?.trim()) return "";
  const n = raw.trim().toLowerCase();
  return INDIAN_STATES.find((s) => s.toLowerCase() === n) || "";
}

function formatGstAddress(parts: {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  fallback?: string;
}): string {
  const joined = [
    parts.addressLine1,
    parts.addressLine2,
    parts.city,
    parts.state,
    parts.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
  return joined || parts.fallback || "";
}

function buyerGaps(form: QuoteFormState) {
  return buyerRequiredGaps(form);
}

const emptyQuote = (): QuoteFormState => ({
  quoteName: "",
  buyerName: "",
  buyerCompany: "",
  buyerEmail: "",
  buyerPhone: "",
  buyerState: "",
  buyerAddress: "",
  buyerGstin: "",
  withGst: true,
  showHsn: true,
  showUnit: true,
  gstMode: "AUTO",
  deliveryCharge: 0,
  discountPercent: 0,
  discountAmount: 0,
  otherTaxAmount: 0,
  otherTaxLabel: "",
  notes: "",
  quoteDate: "",
  introText: "",
  termsText: "",
  closingText: "",
  status: "DRAFT",
  manualOverrides: {},
  lineItems: [
    {
      key: newKey(),
      productId: null,
      description: "",
      aliasName: "",
      qty: 1,
      unit: DEFAULT_QUOTE_UNIT,
      unitPrice: 0,
      costPrice: null,
      costVendorName: "",
      discountPercent: 0,
      warrantyQty: 0,
      warrantyUnit: "years",
      warrantyService: "",
      taxRate: 18,
      hsnCode: "",
      customItem: false,
    },
  ],
});

function finiteAmount(n: number, fallback = 0) {
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function quoteMoneyErrorMessage(error: unknown): string {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const flat = error as {
      formErrors?: string[];
      fieldErrors?: Record<string, string[] | undefined>;
    };
    const fieldHit = Object.values(flat.fieldErrors || {})
      .flat()
      .find((msg) => typeof msg === "string" && msg.trim());
    if (fieldHit) return fieldHit;
    const formHit = (flat.formErrors || []).find(
      (msg) => typeof msg === "string" && msg.trim()
    );
    if (formHit) return formHit;
  }
  return "Save failed";
}

function quoteFormStateForSave(
  state: QuoteFormState,
  commercialTerms: CommercialTerms
): QuoteFormState {
  return {
    ...state,
    termsText: composeCommercialTerms(commercialTerms),
  };
}

function quoteLineTableHasInvalidInputs(
  lineItems: QuoteFormState["lineItems"],
  showHsn: boolean
): boolean {
  return quoteLineTableBlocksAutosave(lineItems, { showHsn });
}

function quoteAutosaveBlockedByInvalidInputs(
  lineItems: QuoteFormState["lineItems"],
  showHsn: boolean,
  footerDrafts: QuoteFooterNumericDrafts,
  commercial: CommercialTerms,
  buyerGstin: string
): boolean {
  return (
    quoteLineTableHasInvalidInputs(lineItems, showHsn) ||
    quoteFooterNumericBlocksAutosave(footerDrafts) ||
    validateQuoteValidity(commercial.validity) != null ||
    buyerGstinFormatError(buyerGstin) != null
  );
}

function savePayloadFromState(
  form: QuoteFormState,
  commercial: CommercialTerms,
  sellerState: string,
  acknowledged?: Record<string, unknown> | null
): Record<string, unknown> {
  const ackLines = Array.isArray(acknowledged?.lineItems)
    ? (acknowledged.lineItems as Array<{ hsnCode?: string | null }>)
    : undefined;
  const linesLive = lineItemsHsnForAutosave(form.lineItems, ackLines);
  const formLive = { ...form, lineItems: linesLive };
  const calcLive = liveQuoteTotalsFromLines(formLive, sellerState);
  return buildQuoteHydrationBaseline(
    quoteSavePayload(
      quoteFormStateForSave(formLive, commercial),
      calcLive
    ) as Record<string, unknown>
  );
}

/** @deprecated Legacy unload path — prefer savePayloadFromState. */
function dirtySavePayload(
  form: QuoteFormState,
  commercial: CommercialTerms,
  sellerState: string,
  acknowledged?: Record<string, unknown> | null,
  options?: { includeFocusedInputs?: boolean }
): Record<string, unknown> {
  if (options?.includeFocusedInputs === false) {
    return savePayloadFromState(form, commercial, sellerState, acknowledged);
  }
  const commercialLive = commercialTermsWithFocusedInput(commercial, "quote-commercial");
  const ackLines = Array.isArray(acknowledged?.lineItems)
    ? (acknowledged.lineItems as Array<{ hsnCode?: string | null }>)
    : undefined;
  const linesBase = lineItemsWithFocusedInput(form.lineItems);
  const linesLive = lineItemsHsnForAutosave(linesBase, ackLines);
  const formLive = { ...form, lineItems: linesLive };
  const calcLive = liveQuoteTotalsFromLines(formLive, sellerState);
  return buildQuoteHydrationBaseline(
    quoteSavePayload(
      quoteFormStateForSave(formLive, commercialLive),
      calcLive
    ) as Record<string, unknown>
  );
}

function quoteSavePayload(
  form: QuoteFormState,
  calc: ReturnType<typeof calculateQuoteTotals>,
  status?: "DRAFT" | "SENT"
) {
  return {
    buyerName: form.buyerName,
    buyerCompany: form.buyerCompany,
    buyerEmail: form.buyerEmail,
    buyerPhone: form.buyerPhone,
    buyerState: form.buyerState,
    buyerAddress: form.buyerAddress,
    buyerGstin: (form.buyerGstin || "").trim().toUpperCase(),
    withGst: form.withGst,
    showHsn: form.showHsn,
    showUnit: form.showUnit,
    gstMode: form.gstMode,
    deliveryCharge: form.deliveryCharge,
    discountPercent: form.discountPercent,
    discountAmount: form.discountAmount,
    otherTaxAmount: form.otherTaxAmount,
    otherTaxLabel: form.otherTaxLabel,
    notes: "",
    quoteNumber: form.quoteNumber,
    quoteName: (form.quoteName ?? "").trim(),
    introText: form.introText,
    termsText: form.termsText,
    closingText: form.closingText,
    quoteDate: form.quoteDate,
    ...(status ? { status } : {}),
    manualOverrides: stripAdjustmentAmountOverrides(form.manualOverrides),
    subtotal: calc.subtotal,
    gstAmount: calc.gstAmount,
    grandTotal: calc.grandTotal,
    lineItems: filterPlaceholderQuoteLines(form.lineItems).map((l, i) => {
      const lineId = persistedQuoteLineIdFromKey(l.key);
      return {
      ...(lineId ? { id: lineId } : {}),
      productId: l.productId,
      description: l.description,
      aliasName: l.aliasName,
      qty: finiteAmount(l.qty),
      unit: normalizeQuoteUnit(l.unit),
      unitPrice: clampQuoteUnitPrice(finiteAmount(l.unitPrice)),
      costPrice:
        l.costPrice != null && l.costPrice > 0
          ? clampQuoteUnitPrice(l.costPrice)
          : null,
      costVendorName: l.costVendorName || "",
      discountPercent: clampDiscountPercent(l.discountPercent ?? 0),
      taxInclusive: Boolean(l.taxInclusive),
      hsnCode: sanitizeHsnInput(l.hsnCode || ""),
      customItem: Boolean(l.customItem),
      warrantyQty: clampWarrantyQty(l.warrantyQty ?? 0),
      warrantyUnit: normalizeWarrantyUnit(l.warrantyUnit),
      warrantyService: normalizeWarrantyService(l.warrantyService),
      taxRate: finiteAmount(l.taxRate),
      sortOrder: i,
    };
    }),
  };
}

function quoteFormStateFromApiQuote(
  api: Record<string, unknown>,
  prior: QuoteFormState,
  company: QuotePreviewCompany,
  hydrateExtras?: { rfqProductSelections?: unknown }
): QuoteFormState {
  const lineItemsRaw = Array.isArray(api.lineItems) ? api.lineItems : [];
  const lineItems: QuoteFormState["lineItems"] = lineItemsRaw.map((row, index) => {
    const li = row as Record<string, unknown>;
    const lineId = typeof li.id === "string" ? li.id : `line-${index}`;
    const existing =
      prior.lineItems.find((line) => line.key === lineId) ?? prior.lineItems[index];
    const base = existing ?? {
      key: lineId,
      productId: null,
      description: "",
      aliasName: "",
      qty: 1,
      unit: "nos",
      unitPrice: 0,
      discountPercent: 0,
      taxRate: 0,
      hsnCode: "",
    };
    const productRow = li.product as Record<string, unknown> | undefined;
    const catalogProduct =
      productRow && typeof productRow.name === "string"
        ? {
            name: productRow.name,
            description:
              typeof productRow.description === "string"
                ? productRow.description
                : null,
          }
        : null;
    const rawProductId =
      li.productId === null || typeof li.productId === "string"
        ? li.productId
        : base.productId;
    const aliasForBind =
      typeof li.aliasName === "string" ? li.aliasName : base.aliasName;
    const customItem =
      typeof li.customItem === "boolean" ? li.customItem : base.customItem ?? false;
    const rfqLineId =
      typeof li.rfqLineId === "number" && Number.isFinite(li.rfqLineId)
        ? li.rfqLineId
        : null;
    const hydrateInput = {
      aliasName: aliasForBind,
      productId: rawProductId,
      customItem,
      rfqLineId,
      rfqProductSelections: hydrateExtras?.rfqProductSelections ?? null,
      product: catalogProduct,
    };
    const productId = hydrateQuoteEditorCatalogBinding(hydrateInput);
    const rawDescription =
      typeof li.description === "string" ? li.description : base.description;

    return {
      ...base,
      key: lineId,
      productId,
      ...(productId == null && rawProductId
        ? {
            catalogName: undefined,
            catalogCode: undefined,
            catalogSourceId: undefined,
          }
        : {}),
      description: displayStoredQuoteLineDescription({
        aliasName: aliasForBind,
        lineDescription: rawDescription,
        hydrate: hydrateInput,
      }),
      aliasName: typeof li.aliasName === "string" ? li.aliasName : base.aliasName,
      qty: typeof li.qty === "number" && Number.isFinite(li.qty) ? li.qty : base.qty,
      unit: typeof li.unit === "string" ? li.unit : base.unit,
      unitPrice:
        typeof li.unitPrice === "number" && Number.isFinite(li.unitPrice)
          ? li.unitPrice
          : base.unitPrice,
      costPrice:
        li.costPrice === null || typeof li.costPrice === "number"
          ? li.costPrice
          : base.costPrice,
      costVendorName:
        typeof li.costVendorName === "string" ? li.costVendorName : base.costVendorName,
      discountPercent:
        typeof li.discountPercent === "number" && Number.isFinite(li.discountPercent)
          ? li.discountPercent
          : base.discountPercent,
      taxInclusive:
        typeof li.taxInclusive === "boolean" ? li.taxInclusive : base.taxInclusive,
      taxRate:
        typeof li.taxRate === "number" && Number.isFinite(li.taxRate)
          ? li.taxRate
          : base.taxRate,
      hsnCode: typeof li.hsnCode === "string" ? li.hsnCode : base.hsnCode,
      customItem: typeof li.customItem === "boolean" ? li.customItem : base.customItem,
      warrantyQty:
        typeof li.warrantyQty === "number" && Number.isFinite(li.warrantyQty)
          ? li.warrantyQty
          : base.warrantyQty,
      warrantyUnit:
        li.warrantyUnit === "months" || li.warrantyUnit === "days"
          ? li.warrantyUnit
          : base.warrantyUnit,
      warrantyService:
        li.warrantyService === "onsite" ||
        li.warrantyService === "offsite" ||
        li.warrantyService === "both"
          ? li.warrantyService
          : base.warrantyService,
    };
  });

  const issuedAt =
    typeof api.issuedAt === "string"
      ? api.issuedAt
      : typeof api.createdAt === "string"
        ? api.createdAt
        : prior.quoteDate;
  const quoteDate =
    issuedAt && !Number.isNaN(new Date(issuedAt).getTime())
      ? formatQuoteInstant(issuedAt, "yyyy-MM-dd")
      : prior.quoteDate;

  return withDocumentDefaults(
    {
      ...prior,
      quoteName: typeof api.quoteName === "string" ? api.quoteName : prior.quoteName,
      quoteNumber:
        typeof api.quoteNumber === "string" ? api.quoteNumber : prior.quoteNumber,
      buyerName: typeof api.buyerName === "string" ? api.buyerName : prior.buyerName,
      buyerCompany:
        typeof api.buyerCompany === "string" ? api.buyerCompany : prior.buyerCompany,
      buyerEmail: typeof api.buyerEmail === "string" ? api.buyerEmail : prior.buyerEmail,
      buyerPhone: typeof api.buyerPhone === "string" ? api.buyerPhone : prior.buyerPhone,
      buyerState: typeof api.buyerState === "string" ? api.buyerState : prior.buyerState,
      buyerAddress:
        typeof api.buyerAddress === "string" ? api.buyerAddress : prior.buyerAddress,
      buyerGstin: typeof api.buyerGstin === "string" ? api.buyerGstin : prior.buyerGstin,
      withGst: typeof api.withGst === "boolean" ? api.withGst : prior.withGst,
      showHsn: api.showHsn === false ? false : prior.showHsn !== false,
      showUnit: api.showUnit === false ? false : prior.showUnit !== false,
      gstMode:
        api.gstMode === "AUTO" || api.gstMode === "IGST" || api.gstMode === "CGST_SGST"
          ? api.gstMode
          : prior.gstMode,
      deliveryCharge:
        typeof api.deliveryCharge === "number" ? api.deliveryCharge : prior.deliveryCharge,
      discountPercent:
        typeof api.discountPercent === "number"
          ? api.discountPercent
          : prior.discountPercent,
      discountAmount:
        typeof api.discountAmount === "number" ? api.discountAmount : prior.discountAmount,
      otherTaxAmount:
        typeof api.otherTaxAmount === "number" ? api.otherTaxAmount : prior.otherTaxAmount,
      otherTaxLabel:
        typeof api.otherTaxLabel === "string" ? api.otherTaxLabel : prior.otherTaxLabel,
      introText: typeof api.introText === "string" ? api.introText : prior.introText,
      termsText: typeof api.termsText === "string" ? api.termsText : prior.termsText,
      closingText: typeof api.closingText === "string" ? api.closingText : prior.closingText,
      quoteDate,
      issuedAtIso:
        typeof api.issuedAt === "string"
          ? api.issuedAt
          : typeof api.createdAt === "string"
            ? api.createdAt
            : prior.issuedAtIso,
      status: prior.status,
      version: typeof api.version === "number" ? api.version : prior.version,
      serverUpdatedAt:
        typeof api.updatedAt === "string" ? api.updatedAt : prior.serverUpdatedAt,
      manualOverrides:
        api.manualOverrides && typeof api.manualOverrides === "object"
          ? (api.manualOverrides as QuoteFormState["manualOverrides"])
          : prior.manualOverrides,
      subtotal: typeof api.subtotal === "number" ? api.subtotal : prior.subtotal,
      gstAmount: typeof api.gstAmount === "number" ? api.gstAmount : prior.gstAmount,
      grandTotal: typeof api.grandTotal === "number" ? api.grandTotal : prior.grandTotal,
      lineItems: lineItems.length > 0 ? lineItems : prior.lineItems,
    },
    company
  );
}

function withDocumentDefaults(
  state: QuoteFormState,
  company: QuotePreviewCompany
): QuoteFormState {
  return {
    ...state,
    showHsn: state.showHsn !== false,
    showUnit: state.showUnit !== false,
    quoteDate: state.quoteDate || todayQuoteDateIso(),
    introText: state.introText?.trim() || quoteIntro(company.name),
    termsText: visibleQuoteTerms(state.termsText),
    closingText: state.closingText?.trim() || QUOTE_CLOSING,
  };
}

export function QuoteBuilder({
  initial,
  sellerState,
  company,
  sendContext,
  quoteStatus,
  rfqId,
  requirementContext,
  attachmentCount = 0,
  remarks = "",
  quoteOwnerLabel,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState<QuoteFormState>(() =>
    withDocumentDefaults(initial || emptyQuote(), company)
  );
  const initialQuote = initial || emptyQuote();
  const [footerNumericDrafts, setFooterNumericDrafts] =
    useState<QuoteFooterNumericDrafts>(() =>
      quoteFooterDraftsFromCharges(
        initialQuote.deliveryCharge,
        initialQuote.otherTaxAmount
      )
    );
  const footerNumericDraftsRef = useRef(footerNumericDrafts);
  footerNumericDraftsRef.current = footerNumericDrafts;
  const deliveryChargeCommittedRef = useRef(form.deliveryCharge);
  const otherTaxCommittedRef = useRef(form.otherTaxAmount);
  const [commercialOverride, setCommercialOverride] =
    useState<CommercialTerms | null>(null);
  const [deferredRequirementRawText, setDeferredRequirementRawText] = useState("");
  const formRef = useRef(form);
  formRef.current = form;
  const sellerStateRef = useRef(sellerState);
  sellerStateRef.current = sellerState;
  const versionRef = useRef<number | undefined>(initial?.version);
  const updatedAtRef = useRef<string | undefined>(initial?.serverUpdatedAt);
  const lastPatchResponseRef = useRef<Record<string, unknown> | null>(null);
  const patchInFlightRef = useRef(false);
  const linePriceBasisRef = useRef<Record<string, number>>(
    Object.fromEntries(
      (initial || emptyQuote()).lineItems.map((line) => [line.key, line.unitPrice])
    )
  );
  const [saving, setSaving] = useState(false);
  const [patchInFlight, setPatchInFlight] = useState(false);
  const [lineDraftTick, setLineDraftTick] = useState(0);
  const bumpLineDraft = useCallback(() => {
    setLineDraftTick((n) => n + 1);
  }, []);
  const [sending, setSending] = useState(false);
  const [searchIdx, setSearchIdx] = useState<number | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [hits, setHits] = useState<ProductHit[]>([]);
  const [searchWeak, setSearchWeak] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchAiLoading, setSearchAiLoading] = useState(false);
  const [searchAiDone, setSearchAiDone] = useState(false);
  const [searchAiError, setSearchAiError] = useState("");
  const [productDetailKey, setProductDetailKey] = useState<string | null>(null);
  const [priceContextProductId, setPriceContextProductId] = useState<string | null>(
    null
  );
  const [msg, setMsg] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const conflictHoldRef = useRef(false);
  const forceSaveRef = useRef(false);
  const [buyerFieldErrors, setBuyerFieldErrors] = useState<BuyerFieldErrors>({});
  const [waivedForKey, setWaivedForKey] = useState<string | null>(null);
  const [readinessPopupOpen, setReadinessPopupOpen] = useState(false);
  const [readinessExportAction, setReadinessExportAction] = useState<
    "pdf" | null
  >(null);
  const [canUndo, setCanUndo] = useState(false);
  const undoStack = useRef<LineItem[][]>([]);
  const catalogMismatchToastKeysRef = useRef<{ signature: string }>({
    signature: "",
  });
  const buyerDialogRef = useRef<HTMLDivElement>(null);
  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({});
  const [gstinTone, setGstinTone] = useState<"" | "ok" | "error">("");
  const [sendOpen, setSendOpen] = useState(false);
  const [sendChannel, setSendChannel] = useState<QuoteSendChannel>("EMAIL");
  const [sendTo, setSendTo] = useState("");
  const [sendNote, setSendNote] = useState("");
  const [sendHint, setSendHint] = useState("");
  const [sendError, setSendError] = useState("");
  const [gstinFetching, setGstinFetching] = useState(false);
  const [gstinMsg, setGstinMsg] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSection, setPreviewSection] = useState<PreviewSection | null>(null);
  const [unloadSyncing, setUnloadSyncing] = useState(false);
  const bootServerUpdatedAtRef = useRef(
    typeof initial?.serverUpdatedAt === "string" ? initial.serverUpdatedAt : ""
  );
  const [catalogMenuRect, setCatalogMenuRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [buyerOpen, setBuyerOpen] = useState(false);
  const [buyerDraft, setBuyerDraft] = useState<QuoteBuyerDialogDraft | null>(
    null
  );
  const [buyerIntent, setBuyerIntent] = useState<
    "edit" | "pdf" | "print" | "send" | null
  >(null);
  const [buyerError, setBuyerError] = useState("");
  const [hsnConfirmOpen, setHsnConfirmOpen] = useState(false);
  const [unitConfirmOpen, setUnitConfirmOpen] = useState(false);
  const [lineDeleteConfirmIdx, setLineDeleteConfirmIdx] = useState<number | null>(
    null
  );
  const [discountDialog, setDiscountDialog] = useState<{
    percent: number;
    amount: number;
    amountMode: boolean;
    methods: QuoteDiscountMethods;
    hasExistingDiscount: boolean;
  } | null>(null);
  const [markupDialog, setMarkupDialog] = useState<{ percent: number } | null>(
    null
  );
  const [appliedMarkupPercent, setAppliedMarkupPercent] = useState<number | null>(
    () => {
      const stored = (initial || emptyQuote()).manualOverrides.markupPercent;
      return typeof stored === "number" && stored > 0 ? stored : null;
    }
  );
  const preMarkupSellPricesRef = useRef<Record<string, number> | null>(null);
  const [buyerContacts, setBuyerContacts] = useState<ClientContactHit[]>([]);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [attachOpen, setAttachOpen] = useState(false);
  const [attached, setAttached] = useState(attachmentCount);
  const [showVendorCost, setShowVendorCost] = useState(false);
  const [showMarketplace, setShowMarketplace] = useState(false);
  const [marketplaceByQuery, setMarketplaceByQuery] = useState<
    Record<string, { loading: boolean; prices: MarketplacePriceStackValue | null }>
  >({});
  const marketplaceFetchedRef = useRef<Set<string>>(new Set());
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogByProductId, setCatalogByProductId] = useState<
    Record<string, { loading: boolean; prices: CatalogPriceStackValue | null }>
  >(() => {
    const seed: Record<string, { loading: boolean; prices: CatalogPriceStackValue | null }> =
      {};
    for (const line of (initial || emptyQuote()).lineItems) {
      if (!line.productId) continue;
      const prices = catalogPricesFromLine(line);
      if (!prices) continue;
      seed[line.productId] = { loading: false, prices };
    }
    return seed;
  });
  const catalogFetchedRef = useRef<Set<string>>(new Set());

  const sendDefaults = useMemo(
    () =>
      resolveQuoteSendDefaults({
        rfqChannel: sendContext?.rfqChannel ?? null,
        buyerEmail: form.buyerEmail,
        buyerPhone: form.buyerPhone,
        customerEmail: sendContext?.customerEmail,
        customerPhone: sendContext?.customerPhone,
      }),
    [
      sendContext?.rfqChannel,
      sendContext?.customerEmail,
      sendContext?.customerPhone,
      form.buyerEmail,
      form.buyerPhone,
    ]
  );

  function openSendModal(channel: QuoteSendChannel = "EMAIL") {
    if (!formRef.current.id) {
      setMsg("Could not save quote before sending");
      return;
    }
    setSendChannel(channel);
    if (channel === "EMAIL") {
      setSendTo(
        formRef.current.buyerEmail.trim() ||
          sendContext?.customerEmail?.trim() ||
          sendDefaults.suggestedTo
      );
      setSendHint("Sends the quotation PDF to this email.");
    } else {
      setSendTo(
        formRef.current.buyerPhone.trim() ||
          sendContext?.customerPhone?.trim() ||
          ""
      );
      setSendHint(
        "Sends the quotation PDF. WhatsApp only delivers this if the buyer has messaged the business number in the last 24 hours."
      );
    }
    setSendNote("");
    setSendError("");
    setSendOpen(true);
  }

  function openBuyerPanel(intent: "edit" | "pdf" | "print" | "send") {
    setBuyerIntent(intent);
    setBuyerError("");
    setBuyerFieldErrors({});
    setBuyerDraft(snapshotBuyerDialogDraftFromForm(formRef.current));
    setBuyerContacts([]);
    setSelectedContactId("");
    setGstinTone("");
    setGstinMsg("");
    setBuyerOpen(true);
  }

  function allowZeroPricedExport(): boolean {
    return confirmZeroPricedExport(formRef.current.lineItems, (message) =>
      window.confirm(message)
    );
  }

  function startPrint() {
    const popup = openPrintWindow();
    if (popup.blocked || !popup.win) {
      setMsg(PRINT_BLOCKED_MESSAGE);
      void saveQuote();
      return;
    }
    if (!allowZeroPricedExport()) {
      popup.win.close();
      void saveQuote();
      return;
    }
    void (async () => {
      const ok = await saveQuote();
      const id = formRef.current.id;
      if (!ok || !id) {
        popup.win?.close();
        setMsg("Could not save quote before printing");
        return;
      }
      try {
        await printQuotePdf(id, popup);
      } catch (e) {
        if (popup.win && !popup.win.closed) popup.win.close();
        setMsg(e instanceof Error ? e.message : "Print failed");
      }
    })();
  }

  function closeBuyerPanel() {
    setBuyerOpen(false);
    setBuyerDraft(null);
    setBuyerIntent(null);
    setBuyerError("");
    setBuyerFieldErrors({});
    setBuyerContacts([]);
    setSelectedContactId("");
    setGstinTone("");
    setGstinMsg("");
  }

  function requestPdf() {
    if (exportBlockedByReadiness("pdf")) return;
    void (async () => {
      if (!formRef.current.id || hasPendingSaveRef.current) {
        const ok = await saveQuote();
        if (!ok || !formRef.current.id) {
          setMsg("Could not save quote before PDF");
          return;
        }
      }
      if (buyerGaps(formRef.current).length > 0) {
        openBuyerPanel("pdf");
        return;
      }
      if (!allowZeroPricedExport()) return;
      await downloadPdf();
    })();
  }

  function requestPrint() {
    if (exportBlockedByReadiness()) return;
    if (buyerGaps(formRef.current).length > 0) {
      void (async () => {
        const ok = await saveQuote();
        if (!ok || !formRef.current.id) {
          setMsg("Could not save quote before printing");
          return;
        }
        if (buyerGaps(formRef.current).length > 0) {
          openBuyerPanel("print");
          return;
        }
        startPrint();
      })();
      return;
    }
    startPrint();
  }

  function requestSend() {
    if (exportBlockedByReadiness()) return;
    void (async () => {
      const ok = await saveQuote();
      if (!ok || !formRef.current.id) {
        setMsg("Could not save quote before sending");
        return;
      }
      if (buyerGaps(formRef.current).length > 0) {
        openBuyerPanel("send");
        return;
      }
      openSendModal();
    })();
  }

  async function confirmBuyer() {
    const draft =
      buyerDraft ?? snapshotBuyerDialogDraftFromForm(formRef.current);
    const errors = validateBuyerDetails({
      ...draft,
      buyerGstin: draft.buyerGstin,
    });
    const first = BUYER_FIELD_FOCUS_ORDER.find((key) => errors[key as keyof typeof errors]);
    if (first) {
      setBuyerFieldErrors(errors);
      setBuyerError("Fill the highlighted fields before continuing.");
      const el = buyerDialogRef.current?.querySelector(
        `[data-buyer-field="${first}"]`
      );
      if (el instanceof HTMLElement) el.focus();
      return;
    }
    setBuyerFieldErrors({});
    const nextForm = applyBuyerDialogDraftToForm(formRef.current, draft);
    formRef.current = nextForm;
    setForm(nextForm);
    const intent = buyerIntent;
    closeBuyerPanel();
    if (intent === "pdf") {
      if (!allowZeroPricedExport()) {
        void saveQuote();
        return;
      }
      void downloadPdf();
      return;
    }
    if (intent === "print") {
      startPrint();
      return;
    }
    if (intent === "send") {
      openSendModal();
    }
  }

  function resetCatalogSearch() {
    setSearchIdx(null);
    setCatalogMenuRect(null);
    setSearchQ("");
    setHits([]);
    setSearchWeak(false);
    setSearchLoading(false);
    setSearchAiLoading(false);
    setSearchAiDone(false);
    setSearchAiError("");
  }

  useEffect(() => {
    if (!rfqId || !showVendorCost) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/rfqs/${rfqId}/vendors`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { matches?: VendorPriceMatch[] };
        const groups = vendorQuotesFromMatches(data.matches || []);
        if (cancelled || groups.length === 0) return;
        setForm((f) => ({
          ...f,
          lineItems: f.lineItems.map((line, index) => {
            const vendorQuotes = vendorQuotesForQuoteLine(
              { aliasName: line.aliasName, sortOrder: index },
              index,
              groups,
              f.lineItems.length
            );
            if (vendorQuotes.length === 0) return line;
            const fallback =
              line.costPrice != null && line.costPrice > 0
                ? null
                : cheapestVendorQuote(vendorQuotes);
            return {
              ...line,
              vendorQuotes,
              costPrice: line.costPrice ?? fallback?.unitPrice ?? null,
              costVendorName: line.costVendorName || fallback?.vendorName || "",
            };
          }),
        }));
      } catch {
        // Quote editor still works without vendor cost lookup.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rfqId, showVendorCost]);

  useEffect(() => {
    if (!requirementContext?.rfqId || requirementContext.rawText.trim()) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/rfqs/${requirementContext.rfqId}`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { rawText?: string };
        if (cancelled || typeof data.rawText !== "string" || !data.rawText.trim()) return;
        setDeferredRequirementRawText(data.rawText);
      } catch {
        // Quote editor still works without full RFQ body text.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requirementContext?.rfqId, requirementContext?.rawText]);

  const marketplaceQueries = useMemo(() => {
    const queries = new Set<string>();
    for (const line of form.lineItems) {
      const query = marketplaceQueryFromText(
        line.catalogName,
        line.aliasName,
        line.description
      );
      if (query) queries.add(query);
    }
    return [...queries];
  }, [form.lineItems]);
  const marketplaceQueryKey = marketplaceQueries.join("\n");

  useEffect(() => {
    if (!showMarketplace) return;
    const queries = marketplaceQueryKey ? marketplaceQueryKey.split("\n") : [];
    let cancelled = false;
    void (async () => {
      for (const query of queries) {
        if (cancelled) return;
        if (marketplaceFetchedRef.current.has(query)) continue;
        marketplaceFetchedRef.current.add(query);
        setMarketplaceByQuery((prev) => ({
          ...prev,
          [query]: { loading: true, prices: prev[query]?.prices ?? null },
        }));
        try {
          const res = await fetch("/api/marketplace/prices", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            best?: MarketplacePriceStackValue;
          };
          if (cancelled) {
            marketplaceFetchedRef.current.delete(query);
            return;
          }
          if (!res.ok) {
            marketplaceFetchedRef.current.delete(query);
            setMarketplaceByQuery((prev) => ({
              ...prev,
              [query]: { loading: false, prices: null },
            }));
            continue;
          }
          setMarketplaceByQuery((prev) => ({
            ...prev,
            [query]: { loading: false, prices: data.best ?? null },
          }));
        } catch {
          marketplaceFetchedRef.current.delete(query);
          if (!cancelled) {
            setMarketplaceByQuery((prev) => ({
              ...prev,
              [query]: { loading: false, prices: null },
            }));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showMarketplace, marketplaceQueryKey]);

  const catalogProductKey = useMemo(
    () =>
      [...new Set(form.lineItems.map((line) => line.productId).filter(Boolean))].join(
        "\n"
      ),
    [form.lineItems]
  );

  useEffect(() => {
    if (!showCatalog) return;
    const ids = catalogProductKey ? catalogProductKey.split("\n") : [];
    let cancelled = false;
    void (async () => {
      for (const productId of ids) {
        if (cancelled) return;
        if (catalogFetchedRef.current.has(productId)) continue;
        catalogFetchedRef.current.add(productId);
        setCatalogByProductId((prev) => ({
          ...prev,
          [productId]: { loading: true, prices: prev[productId]?.prices ?? null },
        }));
        try {
          const res = await fetch(`/api/products/${productId}`);
          const data = (await res.json().catch(() => ({}))) as {
            code?: string;
            sourceProductId?: string | null;
            name?: string;
            lastPrice?: number | null;
            offerPrice?: number | null;
            mrp?: number | null;
            basePrice?: number | null;
          };
          if (cancelled) {
            catalogFetchedRef.current.delete(productId);
            return;
          }
          if (!res.ok) {
            catalogFetchedRef.current.delete(productId);
            setCatalogByProductId((prev) => ({
              ...prev,
              [productId]: { loading: false, prices: null },
            }));
            continue;
          }
          setCatalogByProductId((prev) => ({
            ...prev,
            [productId]: { loading: false, prices: catalogPricesFromProduct(data) },
          }));
          // Keep internal catalog reference fields fresh for the editor-only chip.
          setForm((f) => {
            let changed = false;
            const lineItems = f.lineItems.map((line) => {
              if (line.productId !== productId) return line;
              const next = {
                ...line,
                catalogCode: line.catalogCode || data.code || "",
                catalogSourceId:
                  line.catalogSourceId ?? data.sourceProductId ?? null,
                catalogName: line.catalogName || data.name || "",
                catalogLastPrice: data.lastPrice ?? line.catalogLastPrice ?? null,
                catalogOfferPrice: data.offerPrice ?? line.catalogOfferPrice ?? null,
                catalogMrp: productCatalogMrpValue(data.mrp, {
                  rejectIfEqualsCost:
                    data.basePrice != null && data.basePrice > 0
                      ? data.basePrice
                      : line.costPrice ?? null,
                }),
              };
              if (
                next.catalogCode !== line.catalogCode ||
                next.catalogSourceId !== line.catalogSourceId ||
                next.catalogName !== line.catalogName
              ) {
                changed = true;
              }
              return next;
            });
            return changed ? { ...f, lineItems } : f;
          });
        } catch {
          catalogFetchedRef.current.delete(productId);
          if (!cancelled) {
            setCatalogByProductId((prev) => ({
              ...prev,
              [productId]: { loading: false, prices: null },
            }));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showCatalog, catalogProductKey]);

  useEffect(() => {
    if (searchIdx == null || searchQ.trim().length < 1) {
      const timeout = setTimeout(() => {
        setHits([]);
        setSearchWeak(false);
        setSearchLoading(false);
      }, 0);
      return () => clearTimeout(timeout);
    }
    let cancelled = false;
    const query = searchQ.trim();
    const t = setTimeout(async () => {
      setSearchLoading(true);
      setSearchAiDone(false);
      setSearchAiError("");
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(query)}&active=true&take=25&withMeta=1`
        );
        const data = await res.json();
        if (cancelled) return;
        const normalizeHits = (rows: ProductHit[]) =>
          rows.map((row) => ({
            ...row,
            offerPrice: catalogPickUnitPrice(row),
          }));
        if (Array.isArray(data)) {
          setHits(normalizeHits(data));
          setSearchWeak(false);
        } else if (data && Array.isArray(data.products)) {
          setHits(normalizeHits(data.products));
          setSearchWeak(Boolean(data.weak));
        } else {
          setHits([]);
          setSearchWeak(true);
        }
      } catch {
        if (!cancelled) {
          setHits([]);
          setSearchWeak(true);
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchQ, searchIdx]);

  useLayoutEffect(() => {
    if (searchIdx == null) {
      setCatalogMenuRect(null);
      return;
    }
    const update = () => {
      const el = document.querySelector(`[data-catalog-trigger="${searchIdx}"]`);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setCatalogMenuRect({
        top: rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 360)),
        width: Math.min(352, window.innerWidth - 16),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [searchIdx, searchQ, hits.length, searchLoading, searchAiLoading]);

  const stockProductKey = useMemo(
    () =>
      stableSortedProductIdsKey(
        form.lineItems
          .map((line) => line.productId)
          .filter((id): id is string => Boolean(id))
      ),
    [form.lineItems]
  );

  const stockLookupEnabled =
    Boolean(stockProductKey) && (showCatalog || showVendorCost);

  const { data: scopedStockMap } = useQuery({
    queryKey: rfqKeys.inventoryBalances(stockProductKey),
    queryFn: () => fetchInventoryBalancesMap(stockProductKey),
    enabled: stockLookupEnabled,
    staleTime: 120_000,
    placeholderData: (previous) => previous,
  });

  const priceContextQuery = useQuery({
    queryKey: ["product-price-context", priceContextProductId],
    enabled: Boolean(priceContextProductId),
    queryFn: async () => {
      const res = await fetch(
        `/api/products/${priceContextProductId}/price-context?limit=5`
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body.error === "string" ? body.error : "Could not load price history"
        );
      }
      return body as import("@/lib/product-price").ProductPriceContext;
    },
  });

  useEffect(() => {
    if (scopedStockMap && Object.keys(scopedStockMap).length > 0) {
      setStockByProductId((prev) => ({ ...prev, ...scopedStockMap }));
    }
  }, [scopedStockMap]);

  async function searchCatalogWithAi() {
    const query = searchQ.trim();
    if (query.length < 2 || searchAiLoading) return;
    setSearchAiLoading(true);
    setSearchAiError("");
    try {
      const res = await fetch("/api/products/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: query }),
      });
      const data = await res.json().catch(() => ({}));
      if (searchQ.trim() !== query) return;
      if (!res.ok) {
        setSearchAiError(
          typeof data.error === "string" ? data.error : "AI search failed"
        );
        return;
      }
      setHits(
        Array.isArray(data.products)
          ? data.products.map((row: ProductHit) => ({
              ...row,
              offerPrice: catalogPickUnitPrice(row),
            }))
          : []
      );
      setSearchAiDone(true);
      setSearchWeak(false);
    } catch {
      if (searchQ.trim() === query) {
        setSearchAiError("AI search failed");
      }
    } finally {
      setSearchAiLoading(false);
    }
  }

  const formForTotals = useMemo(() => {
    const deliveryCharge = quoteFooterNumericParsedValue(
      footerNumericDrafts.deliveryCharge,
      form.deliveryCharge
    );
    const otherTaxAmount = quoteFooterNumericParsedValue(
      footerNumericDrafts.otherTaxAmount,
      form.otherTaxAmount
    );
    if (
      deliveryCharge === form.deliveryCharge &&
      otherTaxAmount === form.otherTaxAmount
    ) {
      return form;
    }
    return { ...form, deliveryCharge, otherTaxAmount };
  }, [form, footerNumericDrafts]);

  const calc = useMemo(
    () => liveQuoteTotalsFromLines(formForTotals, sellerState),
    [formForTotals, sellerState]
  );

  useEffect(() => {
    if (deliveryChargeCommittedRef.current !== form.deliveryCharge) {
      deliveryChargeCommittedRef.current = form.deliveryCharge;
      setFooterNumericDrafts((d) => ({
        ...d,
        deliveryCharge: quoteFooterNumericDraftFromNumber(form.deliveryCharge),
      }));
    }
    if (otherTaxCommittedRef.current !== form.otherTaxAmount) {
      otherTaxCommittedRef.current = form.otherTaxAmount;
      setFooterNumericDrafts((d) => ({
        ...d,
        otherTaxAmount: quoteFooterNumericDraftFromNumber(form.otherTaxAmount),
      }));
    }
  }, [form.deliveryCharge, form.otherTaxAmount]);

  const commercial = useMemo(
    () =>
      commercialOverride ??
      parseCommercialTerms(form.termsText, company.paymentTerms),
    [commercialOverride, form.termsText, company.paymentTerms]
  );
  const commercialRef = useRef(commercial);
  commercialRef.current = commercial;

  const appliedLineDiscountPercent = useMemo(
    () => uniformLineDiscountPercent(form.lineItems),
    [form.lineItems]
  );
  const hasAnyLineDiscount = form.lineItems.some(
    (line) => clampDiscountPercent(line.discountPercent ?? 0) > 0
  );

  const vendorCostTotal = useMemo(() => {
    return form.lineItems.reduce((sum, line) => {
      if (line.costPrice == null || line.costPrice <= 0) return sum;
      const qty = Number.isFinite(line.qty) ? line.qty : 0;
      return sum + line.costPrice * qty;
    }, 0);
  }, [form.lineItems]);

  const markupTotal = useMemo(() => {
    if (appliedMarkupPercent == null || appliedMarkupPercent <= 0) return 0;
    return quoteAppliedMarkupAmount(form.lineItems, appliedMarkupPercent);
  }, [form.lineItems, appliedMarkupPercent]);

  const marginVsCostTotal = useMemo(
    () => quoteMarginVsCost(
      form.withGst
        ? form.lineItems
        : form.lineItems.map((line) => ({ ...line, taxInclusive: false })),
      calc.discountAmount
    ),
    [form.lineItems, form.withGst, calc.discountAmount]
  );

  const calcRef = useRef(calc);
  const reconciledCommercialRef = useRef<CommercialTerms | null>(null);
  const lastAcknowledgedPayloadRef = useRef<Record<string, unknown> | null>(null);
  const [lastSavedJson, setLastSavedJson] = useState<string | null>(null);
  const lastSavedJsonRef = useRef<string | null>(null);
  const autosaveDebounceRef = useRef<number | null>(null);
  const unloadMarkerBootRef = useRef(false);
  const unloadSyncBaselineJsonRef = useRef<string | null>(null);
  const unloadPatchBodyRef = useRef<string | null>(null);
  const previewButtonRef = useRef<HTMLButtonElement | null>(null);
  const latestPayloadRef = useRef<Record<string, unknown>>({});
  const saveGenerationRef = useRef(0);
  const hydratedSaveRef = useRef(false);
  const saveChainRef = useRef(Promise.resolve(true));
  const savingRef = useRef(false);
  calcRef.current = calc;

  const applyPatchAcknowledgement = useCallback(
    ({
      sent,
      serverSaved,
      commercialFieldBases,
    }: {
      sent: Record<string, unknown>;
      serverSaved?: Record<string, unknown>;
      commercialFieldBases?: Record<string, string | undefined>;
    }) => {
      const localCommercial = commercialRef.current;
      let nextTermsText: string | undefined;
      if (
        typeof sent.termsText === "string" &&
        typeof serverSaved?.termsText === "string"
      ) {
        const reconciled = reconcileCommercialTermsFromPatchAck(
          localCommercial,
          sent.termsText,
          serverSaved.termsText,
          commercialFieldBases,
          company.paymentTerms
        );
        if (reconciled) {
          nextTermsText = composeCommercialTerms(reconciled);
          reconciledCommercialRef.current = reconciled;
          const localStillDiffers =
            localCommercial.paymentTerms !== reconciled.paymentTerms ||
            localCommercial.validity !== reconciled.validity ||
            localCommercial.delivery !== reconciled.delivery ||
            JSON.stringify(localCommercial.extra) !==
              JSON.stringify(reconciled.extra);
          if (!localStillDiffers) {
            setCommercialOverride(null);
          }
        }
      }
      const commercialForScalars =
        reconciledCommercialRef.current ?? commercialRef.current;
      const localPayload = buildQuoteHydrationBaseline(
        quoteSavePayload(
          quoteFormStateForSave(formRef.current, commercialForScalars),
          calcRef.current
        ) as Record<string, unknown>
      );
      const scalarPatch = reconcileScalarsFromPatchAck(
        localPayload,
        sent,
        serverSaved
      );
      if (reconciledCommercialRef.current) {
        commercialRef.current = reconciledCommercialRef.current;
      }
      if (nextTermsText || scalarPatch) {
        const next = {
          ...formRef.current,
          ...(nextTermsText ? { termsText: nextTermsText } : {}),
          ...(scalarPatch ?? {}),
        };
        formRef.current = next;
        setForm(next);
      }
    },
    [company.paymentTerms]
  );

  const patchQuote = useCallback(
    async (body: Record<string, unknown>, fieldBases: Record<string, unknown>, commercialFieldBases?: Record<string, string | undefined>) => {
      const id = formRef.current.id;
      if (!id) return { ok: false as const, status: 400 };
      const res = await fetch(`/api/quotes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          fieldBases,
          ...(commercialFieldBases ? { commercialFieldBases } : {}),
          clientSavedAt: Date.now(),
        }),
      });
      if (res.status === 409) {
        const err = await res.json().catch(() => ({}));
        return {
          ok: false as const,
          status: 409,
          error: typeof err.error === "string" ? err.error : undefined,
          serverUpdatedAt:
            typeof err.updatedAt === "string" ? err.updatedAt : undefined,
        };
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return {
          ok: false as const,
          status: res.status,
          error: typeof err.error === "string" ? err.error : undefined,
        };
      }
      const saved = await res.json();
      lastPatchResponseRef.current = saved;
      if (typeof saved.version === "number") {
        versionRef.current = saved.version;
      }
      if (typeof saved.updatedAt === "string") {
        updatedAtRef.current = saved.updatedAt;
      }
      return {
        ok: true as const,
        updatedAt:
          typeof saved.updatedAt === "string" ? saved.updatedAt : undefined,
        saved,
      };
    },
    []
  );

  const patchAutosave = useCallback(async (): Promise<boolean> => {
    const id = formRef.current.id;
    const ack = lastAcknowledgedPayloadRef.current;
    if (!id || !ack) return true;
    if (patchInFlightRef.current) return false;

    const commercialForPayload =
      reconciledCommercialRef.current ?? commercialRef.current;
    const current = savePayloadFromState(
      formRef.current,
      commercialForPayload,
      sellerStateRef.current,
      ack
    );
    const currentJson = JSON.stringify(current);
    if (currentJson === lastSavedJsonRef.current) return true;

    patchInFlightRef.current = true;
    setPatchInFlight(true);
    setSaving(true);
    try {
      const result = await executeQuotePatch({
        acknowledged: ack,
        current,
        defaultPaymentTerms: company.paymentTerms,
        onPatchAcknowledged: (ctx) =>
          applyPatchAcknowledgement({
            sent: ctx.sent,
            serverSaved: ctx.serverSaved,
            commercialFieldBases: ctx.commercialFieldBases,
          }),
        patch: patchQuote,
      });

      if (!result.ok) {
        if (result.status === 409) {
          setConflict(true);
          setSaveError(
            result.error ??
              "This quote was saved in another tab. Reload before saving."
          );
        } else {
          setSaveError(quoteMoneyErrorMessage(result.error || "Save failed"));
        }
        setMsg("");
        return false;
      }

      const nextAck = result.nextAck;
      lastAcknowledgedPayloadRef.current = nextAck;
      const nextSavedJson = JSON.stringify(nextAck);
      lastSavedJsonRef.current = nextSavedJson;
      setLastSavedJson(nextSavedJson);
      const saved = lastPatchResponseRef.current ?? {};
      if (typeof saved.version === "number") {
        versionRef.current = saved.version;
      }
      if (typeof saved.updatedAt === "string") {
        updatedAtRef.current = saved.updatedAt;
      }
      if (typeof saved.version === "number") {
        const serverUpdatedAt =
          typeof saved.updatedAt === "string"
            ? saved.updatedAt
            : formRef.current.serverUpdatedAt;
        if (
          saved.version !== formRef.current.version ||
          serverUpdatedAt !== formRef.current.serverUpdatedAt
        ) {
          const nextForm: QuoteFormState = {
            ...formRef.current,
            version: saved.version,
            serverUpdatedAt,
          };
          formRef.current = nextForm;
          setForm(nextForm);
        }
      }
      setSaveError("");
      setMsg("");
      setNotice("");
      setConflict(false);
      conflictHoldRef.current = false;
      return true;
    } finally {
      patchInFlightRef.current = false;
      setPatchInFlight(false);
      setSaving(savingRef.current);
    }
  }, [applyPatchAcknowledgement, company.paymentTerms, patchQuote]);

  const waitUntilAutosaveClean = useCallback(async () => {
    for (let i = 0; i < 40; i += 1) {
      const commercialForPayload =
        reconciledCommercialRef.current ?? commercialRef.current;
      const current = dirtySavePayload(
        formRef.current,
        commercialForPayload,
        sellerStateRef.current,
        lastAcknowledgedPayloadRef.current
      );
      const currentJson = JSON.stringify(current);
      if (
        currentJson === lastSavedJsonRef.current &&
        !patchInFlightRef.current
      ) {
        return true;
      }
      await patchAutosave();
      await new Promise((r) => setTimeout(r, 25));
    }
    return false;
  }, [patchAutosave]);

  const saveQuote = useCallback((status?: "DRAFT" | "SENT") => {
    const run = async () => {
      savingRef.current = true;
      setSaving(true);
      try {
        for (;;) {
          const snapshot = quoteFormStateForSave(
            formRef.current,
            commercialRef.current
          );
          const block = quoteAmountBlockReason({
            lines: snapshot.lineItems.map((line) => ({
              name: line.aliasName,
              qty: line.qty,
              unitPrice: line.unitPrice,
              discountPercent: line.discountPercent,
            })),
            grandTotal: calcRef.current.grandTotal,
          });
          if (block) {
            setNotice(block);
            setSaveError("");
            return false;
          }
          if (
            quoteOtherTaxBlocksSave(
              snapshot.otherTaxAmount,
              snapshot.otherTaxLabel
            )
          ) {
            setSaveError(
              "Enter a label for other tax when the amount is greater than zero."
            );
            setNotice("");
            return false;
          }

          const payload = quoteSavePayload(snapshot, calcRef.current, status);
          const hydrated = buildQuoteHydrationBaseline(
            payload as Record<string, unknown>
          );
          const json = JSON.stringify(hydrated);
          if (
            !snapshot.id &&
            !status &&
            !shouldAutoCreateNewQuoteDraftFromForm(snapshot, rfqId)
          ) {
            return true;
          }
          if (json === lastSavedJsonRef.current && !status) {
            setMsg("");
            setSaveError("");
            setNotice("");
            return true;
          }

          const isEdit = Boolean(snapshot.id);
          const sendVersion =
            isEdit &&
            !forceSaveRef.current &&
            typeof versionRef.current === "number";
          const generationAtRequest = saveGenerationRef.current;
          const ackBaseline = lastAcknowledgedPayloadRef.current;
          const partialBody =
            isEdit && !status && ackBaseline
              ? diffQuoteSavePayload(ackBaseline, hydrated)
              : null;
          const usePatch =
            isEdit && !status && partialBody != null && Object.keys(partialBody).length > 0;

          if (usePatch) {
            const patchOk = await patchAutosave();
            forceSaveRef.current = false;
            if (!patchOk) {
              return false;
            }
            const saved = lastPatchResponseRef.current ?? {};
            const staleResponse = shouldIgnoreStaleQuoteSave(
              generationAtRequest,
              saveGenerationRef.current
            );
            setMsg("");
            setSaveError("");
            setNotice("");
            setConflict(false);
            conflictHoldRef.current = false;
            if (!staleResponse) {
              if (typeof saved.version === "number") {
                versionRef.current = saved.version;
              }
              if (typeof saved.updatedAt === "string") {
                updatedAtRef.current = saved.updatedAt;
              }
              const nextVersion =
                typeof saved.version === "number"
                  ? saved.version
                  : formRef.current.version;
              const serverUpdatedAt =
                typeof saved.updatedAt === "string"
                  ? saved.updatedAt
                  : formRef.current.serverUpdatedAt;
              const serverChanged =
                (typeof saved.id === "string" &&
                  saved.id !== formRef.current.id) ||
                (typeof saved.quoteNumber === "string" &&
                  saved.quoteNumber !== formRef.current.quoteNumber) ||
                (saved.status === "SENT" &&
                  formRef.current.status !== "SENT");
              const prior = formRef.current;
              if (
                serverChanged ||
                nextVersion !== prior.version ||
                serverUpdatedAt !== prior.serverUpdatedAt
              ) {
                const next: QuoteFormState = {
                  ...prior,
                  id: (saved.id as string) || prior.id,
                  quoteNumber:
                    (saved.quoteNumber as string) || prior.quoteNumber,
                  status: saved.status === "SENT" ? "SENT" : prior.status,
                  version: nextVersion,
                  serverUpdatedAt,
                };
                formRef.current = next;
                setForm(next);
              }
            }
            const latest = JSON.stringify(
              buildQuoteHydrationBaseline(
                quoteSavePayload(
                  quoteFormStateForSave(formRef.current, commercialRef.current),
                  calcRef.current,
                  status
                ) as Record<string, unknown>
              )
            );
            if (latest === lastSavedJsonRef.current) return true;
            continue;
          }

          const method = isEdit ? "PUT" : "POST";
          const bodyPayload = payload;
          const res = await fetch(
            isEdit ? `/api/quotes/${snapshot.id}` : "/api/quotes",
            {
              method,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...bodyPayload,
                ...(sendVersion ? { expectedVersion: versionRef.current } : {}),
              }),
            }
          );
          forceSaveRef.current = false;

          if (res.status === 409) {
            conflictHoldRef.current = true;
            setConflict(true);
            const err = await res.json().catch(() => ({}));
            setSaveError(
              typeof err.error === "string"
                ? err.error
                : "This quote was saved in another tab. Reload before saving."
            );
            return false;
          }

          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            setSaveError(quoteMoneyErrorMessage(err.error));
            setMsg("");
            return false;
          }

          const saved = await res.json();
          if (typeof saved.version === "number") {
            versionRef.current = saved.version;
          }
          if (typeof saved.updatedAt === "string") {
            updatedAtRef.current = saved.updatedAt;
          }
          const staleResponse = shouldIgnoreStaleQuoteSave(
            generationAtRequest,
            saveGenerationRef.current
          );
          if (!staleResponse) {
            lastSavedJsonRef.current = json;
            setLastSavedJson(json);
            lastAcknowledgedPayloadRef.current = hydrated;
          }
          setMsg("");
          setSaveError("");
          setNotice("");
          setConflict(false);
          conflictHoldRef.current = false;
          if (!staleResponse) {
            const nextStatus: QuoteFormState["status"] =
              saved.status === "SENT" ? "SENT" : formRef.current.status;
            const nextVersion =
              typeof saved.version === "number" ? saved.version : formRef.current.version;
            const next: QuoteFormState = {
              ...formRef.current,
              id: saved.id || formRef.current.id,
              quoteNumber: saved.quoteNumber || formRef.current.quoteNumber,
              status: nextStatus,
              version: nextVersion,
              serverUpdatedAt: saved.updatedAt || formRef.current.serverUpdatedAt,
            };
            formRef.current = next;
            if (
              next.id !== snapshot.id ||
              next.quoteNumber !== snapshot.quoteNumber ||
              next.status !== snapshot.status
            ) {
              setForm(next);
            }
            if (
              !isEdit &&
              next.id &&
              window.location.pathname.startsWith("/quotes/new")
            ) {
              window.history.replaceState(
                window.history.state,
                "",
                `/quotes/${next.id}`
              );
            }
          }

          const latest = JSON.stringify(
            buildQuoteHydrationBaseline(
              quoteSavePayload(
                quoteFormStateForSave(formRef.current, commercialRef.current),
                calcRef.current,
                status
              ) as Record<string, unknown>
            )
          );
          if (latest === lastSavedJsonRef.current) return true;
        }
      } catch {
        setSaveError("Save failed");
        return false;
      } finally {
        savingRef.current = false;
        setSaving(patchInFlightRef.current);
      }
    };

    const next = saveChainRef.current.then(run, run);
    saveChainRef.current = next.then(
      () => true,
      () => true
    );
    return next;
  }, [patchAutosave, rfqId]);

  const flushPendingAutosave = useCallback(() => {
    if (autosaveDebounceRef.current != null) {
      window.clearTimeout(autosaveDebounceRef.current);
      autosaveDebounceRef.current = null;
    }
    if (!hydratedSaveRef.current || lastSavedJsonRef.current == null) return;
    const commercialForPayload =
      reconciledCommercialRef.current ?? commercialRef.current;
    const current = savePayloadFromState(
      formRef.current,
      commercialForPayload,
      sellerStateRef.current,
      lastAcknowledgedPayloadRef.current
    );
    const currentJson = JSON.stringify(current);
    if (currentJson === lastSavedJsonRef.current) return;
    if (
      quoteAutosaveBlockedByInvalidInputs(
        formRef.current.lineItems,
        formRef.current.showHsn,
        footerNumericDraftsRef.current,
        commercialForPayload,
        formRef.current.buyerGstin
      )
    ) {
      return;
    }
    if (formRef.current.id) {
      void patchAutosave();
    } else if (shouldAutoCreateNewQuoteDraftFromForm(formRef.current, rfqId)) {
      void saveQuote();
    }
  }, [patchAutosave, saveQuote, rfqId]);

  const currentPayload = useMemo(
    () =>
      savePayloadFromState(
        form,
        commercial,
        sellerState,
        lastAcknowledgedPayloadRef.current
      ),
    [form, commercial, sellerState, lastSavedJson]
  );
  const currentPayloadJson = useMemo(
    () => JSON.stringify(currentPayload),
    [currentPayload]
  );

  const dirtyPayloadJson = useMemo(() => {
    void lineDraftTick;
    const payload = dirtySavePayload(
      form,
      commercial,
      sellerState,
      lastAcknowledgedPayloadRef.current
    );
    return JSON.stringify(payload);
  }, [form, commercial, sellerState, lastSavedJson, lineDraftTick]);

  latestPayloadRef.current = currentPayload;
  lastSavedJsonRef.current = lastSavedJson;

  const hasPendingSave =
    hydratedSaveRef.current &&
    lastSavedJson != null &&
    dirtyPayloadJson !== lastSavedJson;
  const hasPendingSaveRef = useRef(hasPendingSave);
  hasPendingSaveRef.current = hasPendingSave;

  const saveInFlight = saving || patchInFlight || patchInFlightRef.current;
  useDismissOnEscape(buyerOpen && !saveInFlight, closeBuyerPanel);
  useDismissOnEscape(lineDeleteConfirmIdx != null, () =>
    setLineDeleteConfirmIdx(null)
  );

  useEffect(() => {
    const mismatchedLines: Array<{ lineNo: number; label: string }> = [];
    form.lineItems.forEach((line, index) => {
      if (!line.productId || !line.aliasName.trim()) return;
      const mismatched = catalogBindingLooksMismatched(
        line.aliasName,
        [line.catalogName, line.description].filter(Boolean).join(" ")
      );
      if (!mismatched) return;
      const label =
        line.aliasName.trim() ||
        line.catalogName?.trim() ||
        line.description?.trim() ||
        `Line ${index + 1}`;
      mismatchedLines.push({ lineNo: index + 1, label });
    });
    const signature = mismatchedLines.map((m) => `${m.lineNo}:${m.label}`).join("|");
    if (signature === catalogMismatchToastKeysRef.current.signature) return;
    catalogMismatchToastKeysRef.current.signature = signature;
    if (!signature) return;
    const lineNums = [...new Set(mismatchedLines.map((m) => m.lineNo))].join(", ");
    const sample = mismatchedLines
      .slice(0, 3)
      .map((m) => `${m.lineNo} (${m.label})`)
      .join("; ");
    const more =
      mismatchedLines.length > 3 ? ` (+${mismatchedLines.length - 3} more)` : "";
    toast(
      `Catalog mismatch on line${mismatchedLines.length > 1 ? "s" : ""} ${lineNums}: ${sample}${more}. Review catalog bindings.`,
      "info"
    );
  }, [form.lineItems, toast]);

  const quoteSaveStatus = deriveQuoteSaveStatus({
    hydrated: hydratedSaveRef.current,
    hasBaseline: lastSavedJson != null,
    isDirty: hasPendingSave,
    isSaving: saveInFlight,
    hasSaveError: Boolean(saveError) && !conflict,
    hasConflict: conflict,
    isNewQuote: !form.id,
  });
  const quoteSaveStatusRef = useRef<QuoteSaveStatus>(quoteSaveStatus);
  quoteSaveStatusRef.current = quoteSaveStatus;
  const quoteUnloadGuardRef = useRef(
    quoteBeforeUnloadGuardStatus({
      hydrated: hydratedSaveRef.current,
      hasBaseline: lastSavedJson != null,
      dirtyPayloadJson,
      lastSavedJson,
      isSaving: saveInFlight,
      hasSaveError: Boolean(saveError) && !conflict,
      hasConflict: conflict,
      isNewQuote: !form.id,
    })
  );
  quoteUnloadGuardRef.current = quoteBeforeUnloadGuardStatus({
    hydrated: hydratedSaveRef.current,
    hasBaseline: lastSavedJson != null,
    dirtyPayloadJson,
    lastSavedJson,
    isSaving: saveInFlight,
    hasSaveError: Boolean(saveError) && !conflict,
    hasConflict: conflict,
    isNewQuote: !form.id,
  });
  const showRetrySave =
    quoteSaveStatusShowsRetry(quoteSaveStatus) && Boolean(form.id) && !saveInFlight;

  const saveToastIdRef = useRef<number | null>(null);
  const toastedSavedJsonRef = useRef(lastSavedJson);
  useEffect(() => {
    // A fast save can finish before "saving" is ever rendered, so the saved
    // baseline moving is also treated as a completed save.
    const acked =
      toastedSavedJsonRef.current != null && toastedSavedJsonRef.current !== lastSavedJson;
    toastedSavedJsonRef.current = lastSavedJson;
    // Autosave waits for a pause in typing, so the pill appears as soon as an
    // edit is unsaved; otherwise fast saves would only ever show "Saved".
    if (
      quoteSaveStatus === "saving" ||
      (quoteSaveStatus === "unsaved" && hasPendingSave)
    ) {
      saveToastIdRef.current ??= toast.saving("Saving…");
      return;
    }
    const id = saveToastIdRef.current;
    saveToastIdRef.current = null;
    if (quoteSaveStatus === "error" || quoteSaveStatus === "conflict") {
      if (id != null) toast.settle(id, "Not saved", "error");
    } else if (id != null) {
      // "unsaved" here means the request succeeded and newer edits are waiting.
      toast.settle(id, "Saved");
    } else if (acked) {
      toast.settle(toast.saving(), "Saved");
    }
  }, [quoteSaveStatus, hasPendingSave, lastSavedJson, toast]);
  // Leaving the editor mid-save must not strand a spinner.
  useEffect(
    () => () => {
      if (saveToastIdRef.current != null) toast.dismiss(saveToastIdRef.current);
    },
    [toast]
  );

  useEffect(() => {
    if (reconciledCommercialRef.current) {
      const r = reconciledCommercialRef.current;
      if (
        r.paymentTerms === commercial.paymentTerms &&
        r.validity === commercial.validity &&
        r.delivery === commercial.delivery &&
        JSON.stringify(r.extra) === JSON.stringify(commercial.extra)
      ) {
        reconciledCommercialRef.current = null;
      }
    }
  }, [commercial]);

  useEffect(() => {
    if (!hydratedSaveRef.current) {
      const baseline = savePayloadFromState(
        formRef.current,
        commercialRef.current,
        sellerStateRef.current,
        null
      );
      lastAcknowledgedPayloadRef.current = baseline;
      const json = JSON.stringify(baseline);
      lastSavedJsonRef.current = json;
      setLastSavedJson(json);
      hydratedSaveRef.current = true;
      return;
    }
    saveGenerationRef.current += 1;
    if (
      quoteAutosaveBlockedByInvalidInputs(
        form.lineItems,
        form.showHsn,
        footerNumericDrafts,
        commercial,
        form.buyerGstin
      )
    ) {
      return;
    }
    if (lastSavedJson == null || currentPayloadJson === lastSavedJson) {
      return;
    }
    if (
      !formRef.current.id &&
      !shouldAutoCreateNewQuoteDraftFromForm(formRef.current, rfqId)
    ) {
      return;
    }
    if (!formRef.current.id) {
      autosaveDebounceRef.current = window.setTimeout(() => {
        autosaveDebounceRef.current = null;
        void saveQuote();
      }, QUOTE_AUTOSAVE_DEBOUNCE_MS);
      return () => {
        if (autosaveDebounceRef.current != null) {
          window.clearTimeout(autosaveDebounceRef.current);
          autosaveDebounceRef.current = null;
        }
      };
    }
    autosaveDebounceRef.current = window.setTimeout(() => {
      autosaveDebounceRef.current = null;
      void patchAutosave();
    }, QUOTE_AUTOSAVE_DEBOUNCE_MS);
    return () => {
      if (autosaveDebounceRef.current != null) {
        window.clearTimeout(autosaveDebounceRef.current);
        autosaveDebounceRef.current = null;
      }
    };
  }, [
    currentPayloadJson,
    lastSavedJson,
    form.lineItems,
    form.showHsn,
    footerNumericDrafts,
    patchAutosave,
    saveQuote,
    commercial,
    form,
    sellerState,
    rfqId,
  ]);

  const UNLOAD_SYNC_POLL_MS = [500, 1200, 2500] as const;

  useEffect(() => {
    const quoteId = initial?.id;
    if (!quoteId || unloadMarkerBootRef.current) return;
    unloadMarkerBootRef.current = true;
    let marker: ReturnType<typeof tryReadQuoteUnloadSaveMarker> = null;
    try {
      marker = tryReadQuoteUnloadSaveMarker(quoteId);
    } catch {
      clearQuoteUnloadSaveMarker();
      return;
    }
    clearQuoteUnloadSaveMarker();
    if (!marker) return;

    setUnloadSyncing(true);
    const baselineJsonAtMount = lastSavedJsonRef.current;
    unloadSyncBaselineJsonRef.current = baselineJsonAtMount;
    const serverRenderedUpdatedAt = bootServerUpdatedAtRef.current;

    const applyFreshQuote = (saved: Record<string, unknown>) => {
      const commercialForPayload =
        reconciledCommercialRef.current ?? commercialRef.current;
      const nextForm = quoteFormStateFromApiQuote(saved, formRef.current, company);
      formRef.current = nextForm;
      setForm(nextForm);
      const baseline = savePayloadFromState(
        nextForm,
        commercialForPayload,
        sellerStateRef.current,
        null
      );
      const json = JSON.stringify(baseline);
      lastSavedJsonRef.current = json;
      setLastSavedJson(json);
      lastAcknowledgedPayloadRef.current = baseline;
      clearQuoteUnloadSaveMarker();
      setUnloadSyncing(false);
    };

    const pollTimers = UNLOAD_SYNC_POLL_MS.map((delay, index) =>
      window.setTimeout(() => {
        void (async () => {
          try {
            if (baselineJsonAtMount == null) {
              if (index === UNLOAD_SYNC_POLL_MS.length - 1) setUnloadSyncing(false);
              return;
            }
            const commercialForPayload =
              reconciledCommercialRef.current ?? commercialRef.current;
            const currentPayload = savePayloadFromState(
              formRef.current,
              commercialForPayload,
              sellerStateRef.current,
              lastAcknowledgedPayloadRef.current
            );
            const currentJson = JSON.stringify(currentPayload);
            if (currentJson !== baselineJsonAtMount) {
              if (index === UNLOAD_SYNC_POLL_MS.length - 1) setUnloadSyncing(false);
              return;
            }

            const res = await fetch(`/api/quotes/${quoteId}?slim=1`);
            if (!res.ok) {
              if (index === UNLOAD_SYNC_POLL_MS.length - 1) setUnloadSyncing(false);
              return;
            }
            const saved = (await res.json()) as Record<string, unknown>;
            const apiUpdatedAt =
              typeof saved.updatedAt === "string" ? saved.updatedAt : "";
            const isNewer =
              apiUpdatedAt &&
              (!serverRenderedUpdatedAt ||
                new Date(apiUpdatedAt).getTime() >
                  new Date(serverRenderedUpdatedAt).getTime());
            if (isNewer) {
              applyFreshQuote(saved);
              return;
            }
            if (index === UNLOAD_SYNC_POLL_MS.length - 1) {
              setUnloadSyncing(false);
            }
          } catch {
            if (index === UNLOAD_SYNC_POLL_MS.length - 1) setUnloadSyncing(false);
          }
        })();
      }, delay)
    );

    return () => {
      for (const id of pollTimers) window.clearTimeout(id);
    };
  }, [initial?.id, company]);

  useEffect(() => {
    if (!unloadSyncing) return;
    const baseline = unloadSyncBaselineJsonRef.current;
    if (baseline == null) return;
    if (currentPayloadJson !== baseline) {
      setUnloadSyncing(false);
    }
  }, [unloadSyncing, currentPayloadJson]);

  useEffect(() => {
    if (!previewOpen) return;
    previewButtonRef.current?.blur();
    previewButtonRef.current?.removeAttribute("title");
  }, [previewOpen]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.getElementById("quote-editor-main");
    if (!root) return;
    if (unloadSyncing) {
      root.setAttribute("inert", "");
      root.setAttribute("aria-disabled", "true");
    } else {
      root.removeAttribute("inert");
      root.removeAttribute("aria-disabled");
    }
  }, [unloadSyncing]);

  useEffect(() => {
    const livePayload = () => {
      const ack = lastAcknowledgedPayloadRef.current;
      if (!ack) return null;
      const commercialForPayload =
        reconciledCommercialRef.current ?? commercialRef.current;
      return dirtySavePayload(
        formRef.current,
        commercialForPayload,
        sellerStateRef.current,
        ack
      );
    };

    const shouldBlockUnload = () =>
      shouldQuoteEditorWarnBeforeUnload(quoteUnloadGuardRef.current);

    const sendUnloadPatch = () => {
      const id = formRef.current.id;
      const ack = lastAcknowledgedPayloadRef.current;
      if (!id || !ack) return;
      const payload = livePayload();
      if (!payload) return;
      const patch = diffQuoteSavePayload(ack, payload);
      if (!patch || Object.keys(patch).length === 0) return;
      const { fieldBases, commercialFieldBases } = buildQuotePatchEnvelope(
        ack,
        patch,
        company.paymentTerms
      );
      const body = {
        ...patch,
        fieldBases,
        ...(commercialFieldBases ? { commercialFieldBases } : {}),
        clientSavedAt: Date.now(),
      };
      const bodyJson = JSON.stringify(body);
      if (unloadPatchBodyRef.current === bodyJson) return;
      unloadPatchBodyRef.current = bodyJson;
      writeQuoteUnloadSaveMarker({
        quoteId: id,
        ts: Date.now(),
      });
      void fetch(`/api/quotes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: bodyJson,
        keepalive: true,
      });
    };

    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      if (shouldBlockUnload()) sendUnloadPatch();
    };
    const onPageHide = () => {
      if (shouldBlockUnload()) sendUnloadPatch();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!shouldBlockUnload()) return;
      if (formRef.current.id) {
        sendUnloadPatch();
      } else if (shouldAutoCreateNewQuoteDraftFromForm(formRef.current, rfqId)) {
        void saveQuote();
      }
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [saveQuote, company.paymentTerms, rfqId]);

  function rememberLines() {
    const snap = formRef.current.lineItems.map((line) => ({ ...line }));
    const stack = undoStack.current;
    const last = stack[stack.length - 1];
    if (last && JSON.stringify(last) === JSON.stringify(snap)) return;
    stack.push(snap);
    if (stack.length > 40) stack.shift();
    setCanUndo(true);
  }

  function undoLines() {
    const prev = undoStack.current.pop();
    setCanUndo(undoStack.current.length > 0);
    if (!prev) return;
    setForm((f) => ({ ...f, lineItems: prev }));
  }

  function updateLine(idx: number, patch: Partial<LineItem>) {
    rememberLines();
    setForm((f) => {
      const lineItems = f.lineItems.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.qty != null) {
          const q = Number(patch.qty);
          if (!Number.isFinite(q) || q < 1 || q > MAX_QUOTE_LINE_QTY) {
            next.qty = l.qty;
          }
        }
        if (patch.unitPrice != null) {
          // Keep the previous price when the edit is negative or above the column max.
          if (
            !Number.isFinite(patch.unitPrice) ||
            patch.unitPrice < 0 ||
            patch.unitPrice > MAX_QUOTE_SELL_PRICE ||
            patch.unitPrice > MAX_QUOTE_UNIT_PRICE
          ) {
            next.unitPrice = l.unitPrice;
          } else {
            next.unitPrice = clampQuoteUnitPrice(patch.unitPrice);
            linePriceBasisRef.current[next.key] = next.unitPrice;
          }
        }
        if (patch.costPrice != null && patch.costPrice > 0) {
          next.costPrice = clampQuoteUnitPrice(patch.costPrice);
        }
        if (patch.discountPercent != null) {
          const p = Number(patch.discountPercent);
          if (!Number.isFinite(p) || p < 0 || p > 100) {
            next.discountPercent = l.discountPercent;
          } else {
            next.discountPercent = p;
          }
        }
        return next;
      });
      const touchesLinePricing =
        patch.qty != null ||
        patch.unitPrice != null ||
        patch.discountPercent != null;
      // Line Disc% and whole-quote discount are mutually exclusive.
      const touchedLineDiscount =
        patch.discountPercent != null && Number(patch.discountPercent) > 0;
      let manualOverrides = f.manualOverrides;
      if (touchesLinePricing) {
        manualOverrides = {
          ...manualOverrides,
          subtotal: false,
          gstAmount: false,
          grandTotal: false,
        };
      }
      if (touchedLineDiscount && f.discountPercent > 0) {
        manualOverrides = { ...manualOverrides, discountAmount: false };
      }
      const next = {
        ...f,
        lineItems,
        ...(touchesLinePricing || (touchedLineDiscount && f.discountPercent > 0)
          ? {
              manualOverrides,
              ...(touchedLineDiscount && f.discountPercent > 0
                ? { discountPercent: 0, discountAmount: 0 }
                : null),
            }
          : null),
      };
      formRef.current = next;
      return next;
    });
  }

  function applyDiscountSelection(
    percent: number,
    methods: QuoteDiscountMethods,
    fixedAmount = 0
  ) {
    rememberLines();
    const pricedLines = formRef.current.lineItems.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      discountPercent: line.discountPercent ?? 0,
      taxRate: line.taxRate,
      taxInclusive: line.taxInclusive,
    }));
    if (fixedAmount > 0 && methods.method === "header") {
      const validation = validateFixedDiscountAmount(
        fixedAmount,
        grossLineSubtotal(
          pricedLines.map((line) => ({
            ...line,
            unitPrice: preTaxUnitPrice(line, formRef.current.withGst),
          }))
        )
      );
      if (!validation.ok) {
        toast(validation.reason || "Discount is not allowed.", "error");
        return;
      }
      setForm((f) => ({
        ...f,
        discountPercent: 0,
        discountAmount: fixedAmount,
        manualOverrides: { ...f.manualOverrides, discountAmount: false },
        lineItems: applyPercentToLineDiscounts(f.lineItems, 0),
      }));
      return;
    }
    const validation = validateDiscountApplication({
      percent,
      methods,
      lines: pricedLines,
    });
    if (percent > 0 && !validation.ok) {
      toast(validation.reason || "Discount is not allowed.", "error");
      return;
    }
    const { headerPercent, linePercent } = resolveDiscountApplication(
      percent,
      methods
    );
    setForm((f) => ({
      ...f,
      discountPercent: headerPercent,
      discountAmount: 0,
      manualOverrides: { ...f.manualOverrides, discountAmount: false },
      lineItems: applyPercentToLineDiscounts(f.lineItems, linePercent),
    }));
  }

  function clearAllDiscounts() {
    applyDiscountSelection(0, { method: "header" });
  }

  function closeDiscountDialog() {
    setDiscountDialog(null);
  }

  function openDiscountDialog() {
    const linePct = appliedLineDiscountPercent ?? 0;
    const headerPct = form.discountPercent ?? 0;
    const methods = inferDiscountMethods({
      headerPercent: headerPct,
      hasLineDiscount: hasAnyLineDiscount,
    });
    const fixedAmount = form.discountAmount ?? 0;
    const amountMode = headerPct <= 0 && fixedAmount > 0;
    const hasExistingDiscount =
      headerPct > 0 || hasAnyLineDiscount || fixedAmount > 0;
    const percent = hasExistingDiscount
      ? methods.method === "lines"
        ? linePct || headerPct
        : headerPct || linePct
      : 0;
    setDiscountDialog({
      percent: amountMode ? 0 : percent,
      amount: amountMode ? fixedAmount : 0,
      amountMode,
      methods,
      hasExistingDiscount,
    });
  }

  function openMarkupDialog() {
    setMarkupDialog({ percent: appliedMarkupPercent ?? 0 });
  }

  function closeMarkupDialog() {
    setMarkupDialog(null);
  }

  function clearMarkupPrices() {
    rememberLines();
    const preMarkupSnap = preMarkupSellPricesRef.current;
    preMarkupSellPricesRef.current = null;
    setAppliedMarkupPercent(null);
    setForm((f) => {
      const lineItems = restoreSellPricesAfterMarkup(f.lineItems, preMarkupSnap);
      for (const line of lineItems) {
        linePriceBasisRef.current[line.key] = line.unitPrice;
      }
      const manualOverrides = { ...f.manualOverrides };
      delete manualOverrides.markupPercent;
      const next = {
        ...f,
        manualOverrides,
        lineItems,
      };
      formRef.current = next;
      return next;
    });
  }

  function applyMarkup(
    percent: number,
    opts?: { allowSellFallback?: boolean }
  ) {
    const nextPercent = Number.isFinite(percent) && percent > 0 ? percent : 0;
    if (nextPercent <= 0) {
      clearMarkupPrices();
      return;
    }
    rememberLines();
    if (preMarkupSellPricesRef.current == null) {
      preMarkupSellPricesRef.current = snapshotPreMarkupSellPrices(
        formRef.current.lineItems
      );
    }
    setAppliedMarkupPercent(nextPercent);
    setForm((f) => {
      const lineItems = applyMarkupPercentToLines(f.lineItems, nextPercent, opts);
      for (const line of lineItems) {
        linePriceBasisRef.current[line.key] = line.unitPrice;
      }
      const manualOverrides = { ...f.manualOverrides };
      manualOverrides.markupPercent = nextPercent;
      const next = {
        ...f,
        manualOverrides,
        lineItems,
      };
      formRef.current = next;
      return next;
    });
  }

  function clearMarkup() {
    clearMarkupPrices();
  }

  const hasAppliedMarkup =
    appliedMarkupPercent != null && appliedMarkupPercent > 0;

  function addLine() {
    rememberLines();
    const key = newKey();
    linePriceBasisRef.current[key] = 0;
    setForm((f) => ({
      ...f,
      lineItems: [
        ...f.lineItems,
        {
          key,
          productId: null,
          description: "",
          aliasName: "",
          qty: 1,
          unit: DEFAULT_QUOTE_UNIT,
          unitPrice: 0,
          costPrice: null,
          costVendorName: "",
          discountPercent: 0,
          warrantyQty: 0,
          warrantyUnit: "years",
          warrantyService: "",
          taxRate: 18,
          hsnCode: "",
          customItem: false,
        },
      ],
    }));
  }

  function duplicateLine(idx: number) {
    rememberLines();
    const key = newKey();
    setForm((f) => {
      const source = f.lineItems[idx];
      if (!source) return f;
      const copy: LineItem = { ...source, key, productId: source.productId };
      const lineItems = [...f.lineItems];
      lineItems.splice(idx + 1, 0, copy);
      return { ...f, lineItems };
    });
  }

  function moveLine(idx: number, dir: -1 | 1) {
    rememberLines();
    setForm((f) => {
      const next = idx + dir;
      if (next < 0 || next >= f.lineItems.length) return f;
      const lineItems = [...f.lineItems];
      const [row] = lineItems.splice(idx, 1);
      lineItems.splice(next, 0, row);
      return { ...f, lineItems };
    });
  }

  function removeLine(idx: number) {
    rememberLines();
    setForm((f) => ({
      ...f,
      lineItems: f.lineItems.filter((_, i) => i !== idx),
    }));
  }

  function pickProduct(idx: number, p: ProductHit) {
    const current = formRef.current.lineItems[idx];
    const patch = buildCatalogPickLinePatch(p, current);
    if (patch.description.trim().toLowerCase() === p.name.trim().toLowerCase()) {
      patch.description = current?.description || "";
    }
    updateLine(idx, patch);
    catalogFetchedRef.current.add(p.id);
    setCatalogByProductId((prev) => ({
      ...prev,
      [p.id]: { loading: false, prices: catalogPricesFromProduct(p) },
    }));
    resetCatalogSearch();
    setProductDetailKey(null);
    setPriceContextProductId(p.id);
  }

  function searchFromItemBox(idx: number, value: string) {
    const query = value.replace(/\s+/g, " ").trim();
    if (!query) {
      resetCatalogSearch();
      return;
    }
    if (searchIdx !== idx) {
      resetCatalogSearch();
      setProductDetailKey(null);
      setSearchIdx(idx);
    }
    setSearchQ(query);
    setSearchLoading(true);
    setSearchAiDone(false);
    setSearchAiError("");
  }

  function openCatalogSearch(idx: number) {
    resetCatalogSearch();
    setProductDetailKey(null);
    searchFromItemBox(idx, form.lineItems[idx]?.aliasName || "");
    setSearchIdx(idx);
    setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(`[data-catalog-trigger="${idx}"]`)?.focus();
    }, 0);
  }

  /** Close the results once focus leaves both the item box and the list. */
  function closeSearchOnBlur(next: EventTarget | null) {
    const el = next as HTMLElement | null;
    if (el?.closest?.('[data-catalog-results], [data-catalog-trigger]')) return;
    resetCatalogSearch();
  }

  function openMappedProductDetail(idx: number) {
    const line = form.lineItems[idx];
    if (!line?.productId) return;
    resetCatalogSearch();
    setProductDetailKey(line.key);
    setPriceContextProductId(line.productId);
  }

  function resetCalculations() {
    setForm((f) => ({
      ...f,
      manualOverrides: {},
      subtotal: undefined,
      gstAmount: undefined,
      grandTotal: undefined,
    }));
  }

  type BuyerDialogFieldsSource = {
    values: QuoteBuyerDialogDraft;
    setValues: (
      updater: (prev: QuoteBuyerDialogDraft) => QuoteBuyerDialogDraft
    ) => void;
  };

  function setBuyerDraftValues(
    updater: (prev: QuoteBuyerDialogDraft) => QuoteBuyerDialogDraft
  ) {
    setBuyerDraft((prev) => (prev ? updater(prev) : prev));
  }

  function buyerDialogFieldsSource(): BuyerDialogFieldsSource | undefined {
    if (!buyerDraft) return undefined;
    return { values: buyerDraft, setValues: setBuyerDraftValues };
  }

  function patchBuyerFields(
    patch: Partial<QuoteBuyerDialogDraft>,
    source?: BuyerDialogFieldsSource
  ) {
    if (source) {
      source.setValues((prev) => patchBuyerDialogDraft(prev, patch));
      return;
    }
    setForm((f) =>
      applyBuyerDialogDraftToForm(
        f,
        patchBuyerDialogDraft(snapshotBuyerDialogDraftFromForm(f), patch)
      )
    );
  }

  async function fetchBuyerFromGstin(source?: BuyerDialogFieldsSource) {
    const current =
      source?.values ?? snapshotBuyerDialogDraftFromForm(formRef.current);
    const value = current.buyerGstin.trim().toUpperCase();
    if (value.length !== 15) {
      setGstinTone("error");
      setGstinMsg("Invalid GSTIN");
      return;
    }
    setGstinFetching(true);
    setGstinTone("");
    setGstinMsg("");
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "gstin", gstin: value, save: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.verification?.message || "GSTIN lookup failed");
      }
      const v = data.verification || {};
      const a = data.address || {};
      const companyName = (v.legalName || v.tradeName || "").trim();
      const address = formatGstAddress({
        addressLine1: a.addressLine1 || v.address,
        addressLine2: a.addressLine2,
        city: a.city,
        state: a.state || v.stateName,
        postalCode: a.postalCode,
        fallback: v.address,
      });
      const state = matchIndianState(a.state || v.stateName);
      patchBuyerFields(
        {
          buyerGstin: value,
          buyerCompany: companyName || current.buyerCompany,
          buyerAddress: address || current.buyerAddress,
          buyerState: state || current.buyerState,
          withGst: true,
        },
        source
      );
      setGstinTone("ok");
      setGstinMsg(companyName ? `Verified · ${companyName}` : "Verified");
    } catch (e) {
      setGstinTone("error");
      setGstinMsg(
        e instanceof Error && e.message ? e.message : "Invalid GSTIN"
      );
    } finally {
      setGstinFetching(false);
    }
  }

  function applyContact(
    contact: ClientContactHit | null,
    fallback?: ClientHit | null,
    source?: BuyerDialogFieldsSource
  ) {
    const fields = contact
      ? { name: contact.name, email: contact.email, phone: contact.phone }
      : fallback
        ? contactFieldsFromClient(fallback)
        : null;
    if (!fields) return;
    const base = source?.values ?? snapshotBuyerDialogDraftFromForm(formRef.current);
    patchBuyerFields(
      {
        buyerName: fields.name || base.buyerName,
        buyerEmail: fields.email || base.buyerEmail,
        buyerPhone: fields.phone || base.buyerPhone,
      },
      source
    );
  }

  async function applySelectedClient(
    client: ClientHit | null,
    source?: BuyerDialogFieldsSource
  ) {
    if (!client) {
      setBuyerContacts([]);
      setSelectedContactId("");
      return;
    }
    const initialContacts = client.contacts || [];
    const initial = initialContacts.find((c) => c.isPrimary) || initialContacts[0] || null;
    setBuyerContacts(initialContacts);
    setSelectedContactId(initial?.id || "");
    const fields = contactFieldsFromClient(client);
    const base = source?.values ?? snapshotBuyerDialogDraftFromForm(formRef.current);
    patchBuyerFields(
      {
        buyerCompany: client.legalName || client.tradeName || base.buyerCompany,
        buyerName: fields.name || base.buyerName,
        buyerEmail: fields.email || base.buyerEmail,
        buyerPhone: fields.phone || base.buyerPhone,
        buyerGstin: (client.gstin || base.buyerGstin).toUpperCase(),
      },
      source
    );
    try {
      const res = await fetch(`/api/parties/${client.id}`);
      if (!res.ok) return;
      const full = await res.json();
      const a = full.billingAddress as
        | {
            addressLine1?: string;
            addressLine2?: string | null;
            city?: string;
            state?: string;
            postalCode?: string;
          }
        | null;
      const address = a
        ? formatGstAddress({
            addressLine1: a.addressLine1,
            addressLine2: a.addressLine2 || undefined,
            city: a.city,
            state: a.state,
            postalCode: a.postalCode,
          })
        : "";
      const state = matchIndianState(a?.state);
      const contacts = Array.isArray(full.contacts) ? (full.contacts as ClientContactHit[]) : [];
      const primary = contacts.find((c) => c.isPrimary) || contacts[0] || null;
      setBuyerContacts(contacts);
      setSelectedContactId(primary?.id || "");
      const next = contactFieldsFromClient(full);
      const loaded = source?.values ?? snapshotBuyerDialogDraftFromForm(formRef.current);
      patchBuyerFields(
        {
          buyerCompany: full.legalName || loaded.buyerCompany,
          buyerName: next.name || loaded.buyerName,
          buyerEmail: next.email || loaded.buyerEmail,
          buyerPhone: next.phone || loaded.buyerPhone,
          buyerGstin: (full.gstin || loaded.buyerGstin || "").toUpperCase(),
          buyerAddress: address || loaded.buyerAddress,
          buyerState: state || loaded.buyerState,
        },
        source
      );
    } catch {
      // Slim autocomplete fields already applied
    }
  }

  async function onSave(e: FormEvent, status?: "DRAFT" | "SENT") {
    e.preventDefault();
    await saveQuote(status);
  }

  async function downloadPdf() {
    const needsSave = !formRef.current.id || hasPendingSaveRef.current;
    if (needsSave) {
      const saved = await saveQuote();
      if (!saved || !formRef.current.id) {
        setMsg("Could not save quote before PDF");
        return;
      }
    }
    const id = formRef.current.id;
    if (!id) {
      setMsg("Could not save quote before PDF");
      return;
    }
    const pdfOptions = needsSave
      ? {
          versionMs: quotePdfVersionMs(
            updatedAtRef.current ||
              formRef.current.serverUpdatedAt ||
              new Date().toISOString()
          ),
        }
      : undefined;
    try {
      await downloadQuotePdf(id, formRef.current.quoteNumber || "quote", pdfOptions);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "PDF generation failed");
    }
  }

  async function sendQuote() {
    const to = sendTo.trim();
    if (!to) {
      setSendError("Enter who to send this quote to.");
      return;
    }
    const sendForm = formRef.current;
    if (quoteOtherTaxBlocksSave(sendForm.otherTaxAmount, sendForm.otherTaxLabel)) {
      setSendError(
        "Enter a label for other tax when the amount is greater than zero."
      );
      return;
    }
    setSending(true);
    setSendError("");
    setMsg("");

    const savedOk = await saveQuote();
    const id = formRef.current.id;
    if (!savedOk || !id) {
      setSending(false);
      setSendError("Could not save quote before sending");
      return;
    }

    const res = await fetch(`/api/quotes/${id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: sendChannel,
        to,
        note: sendNote.trim() || undefined,
      }),
    });
    setSending(false);

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setSendError(
        typeof err.error === "string" ? err.error : "Send failed"
      );
      return;
    }

    const data = (await res.json().catch(() => ({}))) as {
      deliveryNote?: string;
      to?: string;
    };
    setForm((f) => ({ ...f, status: "SENT" }));
    setSendOpen(false);
    setMsg(
      data.deliveryNote ||
        (sendChannel === "EMAIL"
          ? `Quote emailed to ${to}`
          : `Quote sent to ${data.to || to}`)
    );
    router.refresh();
  }

  const hasOverrides = hasManualMoneyOverride(form.manualOverrides);
  const requirementText = [
    requirementContext?.subject,
    requirementContext?.rawText?.trim() || deferredRequirementRawText,
  ]
    .filter(Boolean)
    .join("\n");
  const deliveryAsk = useMemo(
    () => extractDeliveryAsk(requirementText),
    [requirementText]
  );
  const warrantyAsk = useMemo(
    () => extractWarrantyAsk(requirementText),
    [requirementText]
  );
  const suggestedState = useMemo(
    () => (form.buyerState.trim() ? null : extractIndianState(requirementText)),
    [form.buyerState, requirementText]
  );
  useEffect(() => {
    setCommercialOverride(null);
  }, [initial?.id]);

  const readinessGaps = useMemo(
    () =>
      collectReadinessGaps({
        buyerCompany: form.buyerCompany,
        buyerAddress: form.buyerAddress,
        buyerState: form.buyerState,
        buyerGstin: form.buyerGstin,
        sellerGstin: company.gstin,
        warrantyAsked: rfqMentionsWarranty(requirementText),
        stockByProductId,
        termsMissing:
          /\bdeliver/i.test(requirementText) && !commercial.delivery.trim(),
        validity: commercial.validity,
        rfqItems: requirementContext?.items ?? [],
        lines: form.lineItems.map((line) => ({
          name: line.aliasName || line.description,
          unitPrice: line.unitPrice,
          hsnCode: line.hsnCode,
          warrantyQty: line.warrantyQty,
          productId: line.productId,
          customItem: line.customItem,
          qty: line.qty,
          unit: line.unit,
        })),
      }),
    [
      form.buyerCompany,
      form.buyerAddress,
      form.buyerState,
      form.buyerGstin,
      company.gstin,
      form.lineItems,
      requirementText,
      stockByProductId,
      commercial.delivery,
      commercial.validity,
      requirementContext?.items,
    ]
  );
  const waiveableGaps = waiveableReadinessGaps(readinessGaps);
  const readinessKey = waiveableGaps.map((gap) => gap.id).join("|");
  const readinessWaived = waivedForKey === readinessKey && readinessKey.length > 0;

  function exportBlockedByReadiness(exportIntent?: "pdf") {
    const blocking = readinessGaps.filter(
      (gap) => gap.fix !== "buyer" || gap.id === "buyer-gstin-matches-seller"
    );
    if (blocking.length === 0) {
      setReadinessExportAction(null);
      return false;
    }
    const missingBuyerGaps = buyerGaps(formRef.current);
    const blockedNotice = formatExportReadinessBlockedNotice({
      blockingGaps: blocking,
      missingBuyerGaps,
    });
    const showBlockedNotice = () => {
      setReadinessExportAction(exportIntent ?? null);
      setReadinessPopupOpen(true);
      document.getElementById("quote-readiness")?.scrollIntoView({ block: "center" });
      setNotice(blockedNotice);
    };
    if (
      blocking.some((gap) => gap.id === "validity-invalid")
    ) {
      showBlockedNotice();
      return true;
    }
    if (blocking.some((gap) => isNonWaivableReadinessGap(gap))) {
      showBlockedNotice();
      return true;
    }
    if (readinessWaived) {
      setReadinessExportAction(null);
      return false;
    }
    showBlockedNotice();
    return true;
  }

  function focusLineField(index: number, field: "price" | "hsn" | "qty") {
    const el = document.querySelector(`[data-line-field="${field}-${index}"]`);
    const target =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el
        : el?.querySelector("input, textarea");
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: "center" });
      target.focus();
    }
  }

  function fixReadinessGap(gap: ReadinessGap) {
    setReadinessPopupOpen(false);
    if (gap.fix === "buyer") openBuyerPanel("edit");
    else if (gap.fix === "price" && gap.lineIndex != null)
      focusLineField(gap.lineIndex, "price");
    else if (gap.fix === "hsn" && gap.lineIndex != null) {
      setForm((f) => ({ ...f, showHsn: true }));
      window.requestAnimationFrame(() => focusLineField(gap.lineIndex!, "hsn"));
    }
    else if (gap.fix === "stock" && gap.lineIndex != null)
      focusLineField(gap.lineIndex, "qty");
    else if (gap.fix === "qty" && gap.lineIndex != null)
      focusLineField(gap.lineIndex, "qty");
    else if (gap.fix === "rfq") {
      document.getElementById("quote-line-table")?.scrollIntoView({ block: "center" });
      if (gap.lineIndex != null) focusLineField(gap.lineIndex, "qty");
    } else if (gap.fix === "warranty" || gap.fix === "terms") {
      document.getElementById("quote-commercial")?.scrollIntoView({ block: "center" });
    }
  }

  function updateCommercial(patch: Partial<CommercialTerms>) {
    reconciledCommercialRef.current = null;
    setCommercialOverride((prev) => ({
      ...(prev ?? parseCommercialTerms(form.termsText, company.paymentTerms)),
      ...patch,
    }));
  }

  function commitCommercialFields() {
    setCommercialOverride((prev) => {
      if (!prev) return prev;
      if (validateQuoteValidity(prev.validity)) return prev;
      setForm((f) => ({ ...f, termsText: composeCommercialTerms(prev) }));
      return null;
    });
  }

  const commercialValidityError = validateQuoteValidity(commercial.validity);
  const destinationLabel =
    sendChannel === "EMAIL" ? "Email address" : "WhatsApp number";
  const destinationPlaceholder =
    sendChannel === "EMAIL" ? "buyer@company.com" : "+919876543210";

  function renderBuyerFields(source?: BuyerDialogFieldsSource) {
    const buyerValues =
      source?.values ?? snapshotBuyerDialogDraftFromForm(form);
    const gstinFormatError =
      buyerFieldErrors.buyerGstin ??
      buyerGstinFormatError(buyerValues.buyerGstin);
    const gstinStateConflict = buyerGstinStateMismatch(
      buyerValues.buyerGstin,
      buyerValues.buyerState
    );
    const border = (invalid?: string) =>
      `w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green ${
        invalid ? "border-[1.5px] border-red-600" : "border-light-green/40"
      }`;
    return (
      <div className="space-y-3">
        <label className="block text-xs">
          <span className="mb-0.5 block text-mid-green">
            Company (official name) <span className="text-red-600">*</span>
          </span>
          <ClientCompanyField
            name="buyerCompany"
            fieldId="buyerCompany"
            invalid={Boolean(buyerFieldErrors.buyerCompany)}
            inputClassName={border(buyerFieldErrors.buyerCompany)}
            maxLength={MAX_BUYER_COMPANY_LENGTH}
            value={buyerValues.buyerCompany}
            email={buyerValues.buyerEmail}
            phone={buyerValues.buyerPhone}
            placeholder="Type client name or initials"
            onChange={(next) => {
              setBuyerFieldErrors((prev) => ({ ...prev, buyerCompany: undefined }));
              patchBuyerFields({ buyerCompany: next }, source);
            }}
            onSelectClient={(client) => void applySelectedClient(client, source)}
          />
          {buyerFieldErrors.buyerCompany ? (
            <span className="mt-1 block text-xs text-red-700">
              {buyerFieldErrors.buyerCompany}
            </span>
          ) : null}
        </label>
        <label className="block text-xs">
          <span className="mb-0.5 block text-mid-green">GSTIN</span>
          <div className="flex gap-1.5">
            <input
              data-buyer-field="buyerGstin"
              value={buyerValues.buyerGstin}
              aria-invalid={Boolean(gstinFormatError) || undefined}
              onChange={(e) => {
                setGstinTone("");
                setGstinMsg("");
                setBuyerFieldErrors((prev) => ({
                  ...prev,
                  buyerGstin: undefined,
                }));
                patchBuyerFields(
                  { buyerGstin: e.target.value.toUpperCase() },
                  source
                );
              }}
              maxLength={15}
              placeholder="15-character GSTIN"
              className={`min-w-0 flex-1 rounded-lg border bg-background px-2.5 py-1.5 font-mono text-sm outline-none focus:border-mid-green ${
                gstinFormatError
                  ? "border-[1.5px] border-red-600"
                  : "border-light-green/40"
              }`}
            />
            <button
              type="button"
              onClick={() => void fetchBuyerFromGstin(source)}
              disabled={
                gstinFetching || buyerValues.buyerGstin.trim().length !== 15
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-mid-green/40 px-2.5 py-1.5 text-xs hover:bg-mid-green/10 disabled:opacity-50"
            >
              {gstinFetching ? "Fetching…" : "Fetch"}
            </button>
          </div>
          {gstinFormatError ? (
            <p className="mt-1 text-xs text-red-700" role="alert">
              {gstinFormatError}
            </p>
          ) : null}
          {gstinStateConflict ? (
            <div
              className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
              role="status"
              data-testid="buyer-gstin-state-mismatch"
            >
              <p>
                GSTIN points to <strong>{gstinStateConflict.gstinState}</strong>{" "}
                but buyer state is <strong>{gstinStateConflict.buyerState}</strong>.
                Tax may use CGST+SGST vs IGST incorrectly until these match.
              </p>
              <button
                type="button"
                className="mt-2 rounded-md bg-amber-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-900"
                onClick={() => {
                  const aligned = buyerStateFromGstin(buyerValues.buyerGstin);
                  if (!aligned) return;
                  setBuyerFieldErrors((prev) => ({
                    ...prev,
                    buyerState: undefined,
                  }));
                  patchBuyerFields({ buyerState: aligned }, source);
                }}
              >
                Use {gstinStateConflict.gstinState} from GSTIN
              </button>
            </div>
          ) : null}
          {isBuyerGstinSameAsSeller(buyerValues.buyerGstin, company.gstin) ? (
            <p className="mt-1 text-xs font-medium text-amber-700" role="status">
              {BUYER_GSTIN_MATCHES_SELLER_MESSAGE}
            </p>
          ) : null}
          {gstinMsg ? (
            <p
              className={`mt-1 text-xs ${
                gstinTone === "error"
                  ? "text-red-700"
                  : gstinTone === "ok"
                    ? "text-mid-green"
                    : "text-dark-primary"
              }`}
            >
              {gstinMsg}
            </p>
          ) : buyerGstinFetchLengthHintVisible({
              trimmedLength: buyerValues.buyerGstin.trim().length,
              hasGstinMessage: false,
              hasFormatError: Boolean(gstinFormatError),
            }) ? (
            <p className="mt-1 text-[11px] text-mid-green/80">
              Fetch stays off until the GSTIN is 15 characters.
            </p>
          ) : null}
        </label>
        {buyerContacts.length > 0 ? (
          <label className="block text-xs">
            <span className="mb-0.5 block text-mid-green">Point of contact</span>
            <select
              value={selectedContactId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedContactId(id);
                applyContact(
                  buyerContacts.find((c) => c.id === id) || null,
                  undefined,
                  source
                );
              }}
              className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
            >
              {buyerContacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.designation ? ` · ${c.designation}` : ""}
                  {c.isPrimary ? " (primary)" : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {(
          [
            ["buyerName", "Contact"],
            ["buyerEmail", "Email"],
            ["buyerPhone", "Phone"],
          ] as const
        ).map(([key, label]) => {
          const fieldError =
            key === "buyerEmail" || key === "buyerPhone"
              ? buyerFieldErrors[key]
              : undefined;
          return (
          <label key={key} className="block text-xs">
            <span className="mb-0.5 block text-mid-green">{label}</span>
            <input
              data-buyer-field={key}
              value={buyerValues[key]}
              inputMode={key === "buyerPhone" ? "tel" : undefined}
              aria-invalid={Boolean(fieldError) || undefined}
              onChange={(e) => {
                const value =
                  key === "buyerPhone"
                    ? sanitizePhoneInput(e.target.value)
                    : e.target.value;
                if (key === "buyerEmail" || key === "buyerPhone") {
                  setBuyerFieldErrors((prev) => ({ ...prev, [key]: undefined }));
                }
                patchBuyerFields({ [key]: value }, source);
              }}
              className={border(fieldError)}
            />
            {fieldError ? (
              <span className="mt-1 block text-xs text-red-700">{fieldError}</span>
            ) : null}
          </label>
          );
        })}
        <label className="block text-xs">
          <span className="mb-0.5 block text-mid-green">
            State (for GST) <span className="text-red-600">*</span>
          </span>
          <select
            data-buyer-field="buyerState"
            value={buyerValues.buyerState}
            aria-invalid={Boolean(buyerFieldErrors.buyerState) || undefined}
            onChange={(e) => {
              setBuyerFieldErrors((prev) => ({ ...prev, buyerState: undefined }));
              patchBuyerFields({ buyerState: e.target.value }, source);
            }}
            className={border(buyerFieldErrors.buyerState)}
          >
            <option value="">Select state</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {buyerFieldErrors.buyerState ? (
            <span className="mt-1 block text-xs text-red-700">
              {buyerFieldErrors.buyerState}
            </span>
          ) : null}
        </label>
        <label className="block text-xs">
          <span className="mb-0.5 block text-mid-green">
            Address <span className="text-red-600">*</span>
          </span>
          <textarea
            data-buyer-field="buyerAddress"
            value={buyerValues.buyerAddress}
            maxLength={MAX_BUYER_ADDRESS_LENGTH}
            aria-invalid={Boolean(buyerFieldErrors.buyerAddress) || undefined}
            onChange={(e) => {
              setBuyerFieldErrors((prev) => ({ ...prev, buyerAddress: undefined }));
              patchBuyerFields({ buyerAddress: e.target.value }, source);
            }}
            rows={3}
            className={border(buyerFieldErrors.buyerAddress)}
          />
          {buyerFieldErrors.buyerAddress ? (
            <span className="mt-1 block text-xs text-red-700">
              {buyerFieldErrors.buyerAddress}
            </span>
          ) : null}
        </label>
      </div>
    );
  }

  function renderPreviewSidebar() {
    const gaps = buyerGaps(form);
    const titles: Record<PreviewSection, { title: string; hint: string }> = {
      buyer: { title: "Buyer", hint: "Appears on the quotation" },
      details: { title: "Date & ref no", hint: "Shown at the top of the quotation" },
      intro: { title: "Intro message", hint: "Shown after Dear Sir" },
      terms: { title: "Terms & conditions", hint: "Shown below the items table" },
    };
  const heading =
    previewSection != null ? titles[previewSection] : null;
    return (
      <div
        className="flex min-h-0 flex-1 flex-col"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
            e.preventDefault();
          }
        }}
      >
        {!(previewOpen && previewSection === null) ? (
          <div className="flex items-start justify-between gap-2 border-b border-light-green/30 px-4 py-3">
            <div>
              <h2 className="text-sm font-medium text-mid-green">
                {heading ? heading.title : "Preview"}
              </h2>
              {previewSection != null || heading ? (
                <p className="mt-0.5 text-[11px] text-mid-green/80">
                  {heading ? heading.hint : ""}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="quote-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {previewSection === null && !previewOpen ? (
            <p className="text-sm text-mid-green">
              No panel selected — use the preview on the right.
            </p>
          ) : null}
          {previewSection === "buyer" ? (
            <>
              {gaps.length > 0 ? (
                <p className="mb-3 rounded-lg bg-mid-green/10 px-3 py-2 text-xs text-dark-secondary">
                  Fill {gaps.join(", ")} so they show on the quote.
                </p>
              ) : null}
              {renderBuyerFields()}
            </>
          ) : null}
          {previewSection === "details" ? (
            <div className="space-y-3">
              <label className="block text-xs">
                <span className="mb-0.5 block text-mid-green">Ref no</span>
                <input
                  value={form.quoteNumber || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, quoteNumber: e.target.value }))
                  }
                  className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
                  placeholder="Q-2026-0001"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-0.5 block text-mid-green">Date</span>
                <input
                  type="date"
                  value={form.quoteDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, quoteDate: e.target.value }))
                  }
                  className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
                />
              </label>
            </div>
          ) : null}
          {previewSection === "intro" ? (
            <label className="block text-xs">
              <span className="mb-0.5 block text-mid-green">Message</span>
              <textarea
                value={form.introText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, introText: e.target.value }))
                }
                rows={8}
                className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
              />
            </label>
          ) : null}
          {previewSection === "terms" ? (
            <div className="space-y-3">
              <label className="block text-xs">
                <span className="mb-0.5 block text-mid-green">Terms</span>
                <textarea
                  value={form.termsText}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, termsText: e.target.value }))
                  }
                  rows={6}
                  className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-0.5 block text-mid-green">Closing</span>
                <textarea
                  value={form.closingText}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, closingText: e.target.value }))
                  }
                  rows={8}
                  className="w-full rounded-lg border border-light-green/40 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  useDismissOnEscape(searchIdx != null, () => {
    resetCatalogSearch();
  });

  function renderCatalogSearchPortal() {
    if (searchIdx == null || !catalogMenuRect || typeof document === "undefined") {
      return null;
    }
    const idx = searchIdx;
    return createPortal(
      <div
        role="dialog"
        aria-label="Catalog search"
        data-catalog-results
        onMouseDown={(e) => e.preventDefault()}
        onBlur={(e) => closeSearchOnBlur(e.relatedTarget)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          document.querySelector<HTMLTextAreaElement>(`[data-catalog-trigger="${idx}"]`)?.focus();
          resetCatalogSearch();
        }}
        style={{
          position: "fixed",
          top: catalogMenuRect.top,
          left: catalogMenuRect.left,
          width: catalogMenuRect.width,
          zIndex: 200,
        }}
        className="rounded-lg border border-light-green/40 bg-background p-2 shadow-lg"
      >
        {searchWeak && searchQ.trim() && !searchAiDone && !searchLoading ? (
          <div className="mb-2 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-1.5 text-xs text-amber-950">
            <p>Catalog match is weak — these may not be the right products.</p>
            <button
              type="button"
              disabled={searchAiLoading || searchQ.trim().length < 2}
              onClick={() => void searchCatalogWithAi()}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-mid-green px-2 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" strokeWidth={2} />
              {searchAiLoading ? "Searching with AI…" : "Search with AI"}
            </button>
          </div>
        ) : null}
        {searchAiError ? (
          <p className="mb-2 px-1 text-xs text-red-700">{searchAiError}</p>
        ) : null}
        {searchAiDone ? (
          <p className="mb-1 px-1 text-[11px] text-mid-green">
            AI suggestions for this requirement
          </p>
        ) : null}
        <div
          className="quote-scroll max-h-[320px] overflow-y-auto overscroll-contain"
          style={{ maxHeight: 320 }}
        >
          {hits.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => pickProduct(idx, h)}
              className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-light-green/20"
            >
              <span className="font-medium">{h.code}</span> — {h.name}
              {h.offerPrice > 0 ? (
                <span className="ml-2 text-xs text-mid-green">
                  {formatMoney(h.offerPrice)}
                </span>
              ) : null}
            </button>
          ))}
          {searchLoading || searchAiLoading ? (
            <p className="px-2 py-2 text-xs text-mid-green">Searching…</p>
          ) : searchQ && hits.length === 0 ? (
            <p className="px-2 py-2 text-xs text-mid-green">
              {searchAiDone ? "AI found no catalog matches" : "No matches"}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={resetCatalogSearch}
          className="mt-1 text-xs text-mid-green"
        >
          Close
        </button>
      </div>,
      document.body
    );
  }

  function renderPreviewModal() {
    return (
      <QuotePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        dismissDisabled={saveInFlight}
        quoteNumber={form.quoteNumber}
        quoteDate={form.quoteDate}
        issuedAtIso={form.issuedAtIso}
        introText={form.introText}
        termsText={form.termsText}
        closingText={form.closingText}
        company={company}
        buyer={{
          name: form.buyerName,
          company: form.buyerCompany,
          email: form.buyerEmail,
          phone: form.buyerPhone,
          state: form.buyerState,
          address: form.buyerAddress,
          gstin: form.buyerGstin,
        }}
        withGst={form.withGst}
        showHsn={form.showHsn}
        onRemoveHsn={() => setHsnConfirmOpen(true)}
        showUnit={form.showUnit}
        onRemoveUnit={() => setUnitConfirmOpen(true)}
        otherTaxLabel={form.otherTaxLabel}
        lineItems={form.lineItems}
        calc={calc}
        discountPercent={form.discountPercent}
        activeSection={previewSection}
        onSelectSection={setPreviewSection}
        sidebar={previewSection != null ? renderPreviewSidebar() : null}
      />
    );
  }

  const productDetailIdx =
    productDetailKey == null
      ? -1
      : form.lineItems.findIndex((l) => l.key === productDetailKey);
  const productDetailLine =
    productDetailIdx >= 0 ? form.lineItems[productDetailIdx] : null;

  const readyToSend = readinessGaps.length === 0;
  const iconBtn =
    "inline-flex h-8 w-8 items-center justify-center rounded-md border border-light-green/35 bg-white text-mid-green hover:bg-light-green/15 disabled:opacity-60";
  const field =
    "h-8 rounded-md border border-light-green/35 bg-background px-2 text-sm outline-none focus:border-mid-green";
  const lineControl =
    "h-9 w-full rounded-md border border-light-green/35 bg-background px-2 text-sm leading-5 outline-none focus:border-mid-green";
  const lineTextarea =
    "block min-h-9 w-full resize-y whitespace-pre-wrap break-words rounded-md border border-light-green/35 bg-background px-2 py-[7px] text-sm leading-5 outline-none focus:border-mid-green [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
  const cellInput = lineControl;
  const compactSelect = `${lineControl} px-1.5`;
  const numInput =
    `${lineControl} text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;
  const moneyInput = `${numInput} font-semibold`;
  const chargeInput =
    `${field} text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;

  const formBody = (
    <form onSubmit={(e) => onSave(e)} className="min-w-0 flex-1 space-y-3 pb-8">
      <header
        data-testid="quote-editor-header"
        className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-light-green/15 bg-white px-3 py-2 shadow-[0_4px_16px_rgba(11,43,38,0.06)]"
      >
        <h1 className="shrink-0 text-lg font-semibold tracking-tight text-dark-primary">
          {form.id ? form.quoteNumber || "Edit quote" : "New quote"}
        </h1>
        <input
          value={form.quoteName}
          maxLength={MAX_QUOTE_NAME_LENGTH}
          onChange={(e) =>
            setForm((f) => {
              const next = { ...f, quoteName: e.target.value };
              formRef.current = next;
              return next;
            })
          }
          placeholder="Quote name"
          aria-label="Quote name"
          onBlur={() => flushPendingAutosave()}
          className="h-8 min-w-0 flex-1 truncate rounded-md border border-light-green/30 bg-background px-2.5 text-sm outline-none placeholder:text-mid-green/55 focus:border-mid-green sm:max-w-xs"
        />
        <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] font-medium capitalize text-dark-secondary">
          {(quoteStatus || form.status).replaceAll("_", " ").toLowerCase()}
        </span>
        {quoteOwnerLabel ? (
          <span
            className="rounded-full bg-mid-green/10 px-2 py-0.5 text-[11px] font-medium text-dark-primary"
            title="Quote owner"
          >
            Owner: {quoteOwnerLabel}
          </span>
        ) : null}
        {showRetrySave ? (
          <button
            type="button"
            className="rounded-full border border-red-200 bg-white px-2 py-0.5 text-[11px] font-medium text-red-800 hover:bg-red-50"
            onClick={() => void patchAutosave()}
          >
            Retry save
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => openBuyerPanel("edit")}
          className="inline-flex h-8 min-w-0 max-w-[18rem] shrink items-center gap-1.5 rounded-md border border-light-green/35 bg-white px-2 text-sm hover:bg-light-green/15"
        >
          <Building2 className="h-3.5 w-3.5 shrink-0 text-mid-green" strokeWidth={1.5} />
          <span className="truncate">
            {form.buyerCompany.trim() || "Add buyer"}
          </span>
          {buyerGaps(form).length > 0 ? (
            <span className="shrink-0 rounded-full bg-dark-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-dark-primary">
              Incomplete
            </span>
          ) : null}
        </button>
        <div className="ml-auto flex items-center gap-1">
          {form.id ? (
            <QuoteRemarksButton key={form.id} quoteId={form.id} initialValue={remarks} />
          ) : null}
          <button
            type="button"
            onClick={() => setReadinessPopupOpen(true)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-background shadow-sm ${
              readyToSend
                ? "bg-emerald-700 hover:bg-emerald-800"
                : "bg-rose-700 hover:bg-rose-800"
            }`}
            title={readyToSend ? "Ready to send" : "Not ready to send — view gaps"}
            aria-label={readyToSend ? "Ready to send" : "Not ready to send"}
          >
            {readyToSend ? (
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            <span className="hidden sm:inline">
              {readyToSend ? "Ready to send" : "Not ready to send"}
            </span>
            {!readyToSend ? (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {readinessGaps.length}
              </span>
            ) : null}
          </button>
          <QuoteCalculator compact className={iconBtn} />
          <button
            key={previewOpen ? "preview-open" : "preview-closed"}
            ref={previewButtonRef}
            type="button"
            onClick={() => {
              void (async () => {
                if (formRef.current.id) {
                  await waitUntilAutosaveClean();
                } else if (
                  (hasPendingSave || savingRef.current) &&
                  shouldAutoCreateNewQuoteDraftFromForm(formRef.current, rfqId)
                ) {
                  await saveQuote();
                }
                previewButtonRef.current?.blur();
                if (typeof document !== "undefined") {
                  (document.activeElement as HTMLElement | null)?.blur();
                }
                setPreviewSection(null);
                setPreviewOpen(true);
              })();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-mid-green px-2.5 text-sm font-medium text-background hover:bg-dark-secondary"
            title={previewOpen ? undefined : "Preview quote"}
            aria-expanded={previewOpen}
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
            Preview
          </button>
          <button type="button" onClick={requestPdf} className={iconBtn} title="Download PDF" aria-label="Download PDF">
            <Download className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={saving || sending}
            onClick={requestSend}
            className={iconBtn}
            title="Email"
            aria-label="Email"
          >
            <Mail className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button type="button" onClick={requestPrint} className={iconBtn} title="Print" aria-label="Print">
            <Printer className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => openSendModal("WHATSAPP")}
            className={iconBtn}
            title="WhatsApp"
            aria-label="WhatsApp"
          >
            <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
          </button>
          {form.id ? (
            <button
              type="button"
              onClick={() => setAttachOpen(true)}
              className={`${iconBtn} relative`}
              title={
                attached > 0
                  ? `Attachments (${attached})`
                  : "Attach note, screenshot, or file"
              }
              aria-label={attached > 0 ? `Upload (${attached} saved)` : "Upload"}
            >
              <Upload className="h-4 w-4" strokeWidth={1.5} />
              {attached > 0 ? (
                <span className="absolute -right-1.5 -top-1.5 min-w-4 rounded-full bg-mid-green px-1 text-center text-[10px] leading-4 text-background">
                  {attached > 9 ? "9+" : attached}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </header>

      {saveError ? (
        <p className="text-sm text-red-700" role="alert">
          {saveError}
          {conflict ? (
            <span className="ml-2 inline-flex gap-2">
              <button
                type="button"
                className="underline"
                onClick={() => window.location.reload()}
              >
                Reload
              </button>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  conflictHoldRef.current = false;
                  forceSaveRef.current = true;
                  setConflict(false);
                  setSaveError("");
                  void saveQuote();
                }}
              >
                Overwrite
              </button>
            </span>
          ) : null}
        </p>
      ) : null}
      {notice ? (
        <p className="text-sm text-red-700" role="alert">
          {notice}
        </p>
      ) : null}
      {msg ? <p className="text-sm text-mid-green">{msg}</p> : null}
      {unloadSyncing ? (
        <p
          className="text-xs font-medium text-mid-green"
          role="status"
          data-testid="quote-unload-syncing"
        >
          Syncing latest…
        </p>
      ) : null}

      <section id="quote-readiness" className="sr-only" aria-hidden>
        Ready to send checklist anchor
      </section>

      <QuoteReadinessModal
        open={readinessPopupOpen}
        onClose={() => {
          setReadinessPopupOpen(false);
          setReadinessExportAction(null);
        }}
        readyToSend={readyToSend}
        readinessGaps={readinessGaps}
        readinessWaived={readinessWaived}
        onWaivedChange={(waived) =>
          setWaivedForKey(waived ? readinessKey : null)
        }
        onFixGap={fixReadinessGap}
        continueAction={
          readinessExportAction === "pdf"
            ? {
                label: "Download anyway",
                onContinue: () => {
                  setReadinessExportAction(null);
                  void (async () => {
                    if (buyerGaps(formRef.current).length > 0) {
                      if (!formRef.current.id || hasPendingSaveRef.current) {
                        const ok = await saveQuote();
                        if (!ok || !formRef.current.id) {
                          setMsg("Could not save quote before PDF");
                          return;
                        }
                      }
                      openBuyerPanel("pdf");
                      return;
                    }
                    if (!allowZeroPricedExport()) return;
                    await downloadPdf();
                  })();
                },
              }
            : undefined
        }
      />

      {renderCatalogSearchPortal()}
      {renderPreviewModal()}

      {productDetailLine?.productId ? (
        <ProductDetailDialog
          productId={productDetailLine.productId}
          seed={{
            id: productDetailLine.productId,
            code: productDetailLine.catalogCode || "",
            name: productDetailLine.catalogName || "",
            sourceProductId: productDetailLine.catalogSourceId,
            description: productDetailLine.description,
            hsnCode: productDetailLine.hsnCode,
            unit: productDetailLine.unit,
            taxRate: productDetailLine.taxRate,
            lastPrice: productDetailLine.catalogLastPrice,
            offerPrice: productDetailLine.catalogOfferPrice,
            mrp: productDetailLine.catalogMrp,
          }}
          onClose={() => setProductDetailKey(null)}
          actions={
            <button
              type="button"
              onClick={() => openCatalogSearch(productDetailIdx)}
              className="inline-flex items-center gap-1 rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm text-mid-green hover:bg-mid-green/10"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
              Change mapping
            </button>
          }
        />
      ) : null}

      {form.id ? (
        <QuoteAttachmentsDialog
          quoteId={form.id}
          quoteNumber={form.quoteNumber || "Quote"}
          quoteName={form.quoteName}
          open={attachOpen}
          onClose={() => setAttachOpen(false)}
          onCountChange={setAttached}
        />
      ) : null}

      {sendOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="send-quote-title"
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="send-quote-title" className="text-lg font-semibold">
                  Send quote
                </h2>
                <p className="mt-1 text-sm text-mid-green">{sendHint}</p>
              </div>
              <button
                type="button"
                onClick={() => setSendOpen(false)}
                className="rounded-lg p-1 hover:bg-light-green/20"
                aria-label="Close"
              >
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">Send via</span>
                <select
                  value={sendChannel}
                  onChange={(e) => {
                    const next = e.target.value as QuoteSendChannel;
                    setSendChannel(next);
                    setSendError("");
                    if (next === "EMAIL") {
                      setSendHint("Sends the quotation PDF to this email.");
                      setSendTo(
                        form.buyerEmail.trim() ||
                          sendContext?.customerEmail?.trim() ||
                          (sendDefaults.suggestedChannel === "EMAIL"
                            ? sendDefaults.suggestedTo
                            : "")
                      );
                    } else {
                      setSendHint(
                        "Sends the quotation PDF. WhatsApp only delivers this if the buyer has messaged the business number in the last 24 hours."
                      );
                      setSendTo(
                        form.buyerPhone.trim() ||
                          sendContext?.customerPhone?.trim() ||
                          (sendDefaults.suggestedChannel === "WHATSAPP"
                            ? sendDefaults.suggestedTo
                            : "")
                      );
                    }
                  }}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                >
                  <option value="EMAIL">Email</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">
                  {destinationLabel}
                </span>
                <input
                  value={sendTo}
                  onChange={(e) => {
                    setSendTo(e.target.value);
                    setSendError("");
                  }}
                  placeholder={destinationPlaceholder}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                />
                <span className="mt-1 block text-xs text-mid-green/80">
                  Pre-filled from the inbound channel — change freely if needed.
                </span>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">
                  Note (optional)
                </span>
                <textarea
                  value={sendNote}
                  onChange={(e) => setSendNote(e.target.value)}
                  rows={2}
                  placeholder="Add a short note for the buyer"
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                />
              </label>

              {sendError ? (
                <p className="text-sm text-dark-primary">{sendError}</p>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving || sending}
                onClick={async (e) => {
                  await onSave(e, "SENT");
                  setSendOpen(false);
                }}
                className="text-sm text-mid-green underline-offset-2 hover:underline disabled:opacity-60"
              >
                Mark sent without sending
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSendOpen(false)}
                  className="rounded-lg border border-light-green/50 px-3 py-2 text-sm hover:bg-light-green/20"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={sendQuote}
                  className="inline-flex items-center gap-2 rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
                >
                  <Send className="h-4 w-4" strokeWidth={1.5} />
                  {sending ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {buyerOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          {...dialogBackdropDismissProps(
            saveInFlight ? () => {} : closeBuyerPanel
          )}
        >
          <div
            ref={buyerDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="buyer-details-title"
            className="quote-scroll max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="buyer-details-title" className="text-lg font-semibold">
                  {buyerIntent === "print"
                    ? "Fill buyer details to print"
                    : buyerIntent === "pdf"
                      ? "Fill buyer details to generate PDF"
                      : buyerIntent === "send"
                        ? "Fill buyer details to send quote"
                        : "Buyer details"}
                </h2>
                {buyerError ? null : (
                  <p className="mt-1 text-sm text-mid-green">
                    Company name, address, and state are required on the quotation.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeBuyerPanel}
                className="rounded-lg p-1 hover:bg-light-green/20"
                aria-label="Close"
              >
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <div className="mt-5">
              {buyerError ? (
                <p
                  className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                  role="alert"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{buyerError}</span>
                </p>
              ) : null}
              {suggestedState ? (
                <button
                  type="button"
                  className="mb-3 text-left text-xs text-mid-green underline"
                  onClick={() => {
                    patchBuyerFields(
                      { buyerState: suggestedState },
                      buyerDialogFieldsSource()
                    );
                  }}
                >
                  Use {suggestedState} from the RFQ (address is not filled in)
                </button>
              ) : null}
              {buyerDraft
                ? renderBuyerFields({
                    values: buyerDraft,
                    setValues: setBuyerDraftValues,
                  })
                : null}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeBuyerPanel}
                className="rounded-lg border border-light-green/50 px-3 py-2 text-sm hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmBuyer()}
                disabled={
                  buyerDraft != null &&
                  buyerGstinFormatError(buyerDraft.buyerGstin) != null
                }
                className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {buyerIntent === "print"
                  ? "Continue to print"
                  : buyerIntent === "pdf"
                    ? "Continue to PDF"
                    : buyerIntent === "send"
                      ? "Continue to send"
                      : "Done"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hsnConfirmOpen ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-dark-primary/40 px-4"
          onClick={() => setHsnConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hsn-confirm-title"
            className="w-full max-w-sm rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="hsn-confirm-title" className="text-lg font-semibold">
              Remove HSN column?
            </h2>
            <p className="mt-2 text-sm text-mid-green">
              Some clients do not need HSN on the quotation. This will hide the
              HSN line from this quote, including the preview and PDF.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHsnConfirmOpen(false)}
                className="rounded-lg border border-light-green/50 px-3 py-2 text-sm hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm((f) => ({ ...f, showHsn: false }));
                  setHsnConfirmOpen(false);
                }}
                className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary"
              >
                Remove HSN
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {lineDeleteConfirmIdx != null &&
      form.lineItems[lineDeleteConfirmIdx] ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-dark-primary/40 px-4"
          {...dialogBackdropDismissProps(() => setLineDeleteConfirmIdx(null))}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="line-delete-confirm-title"
            className="w-full max-w-sm rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="line-delete-confirm-title" className="text-lg font-semibold">
              Delete this line?
            </h2>
            <p className="mt-2 text-sm text-mid-green">
              Remove{" "}
              <span className="font-medium text-dark-primary">
                {form.lineItems[lineDeleteConfirmIdx].description?.trim() ||
                  `line ${lineDeleteConfirmIdx + 1}`}
              </span>{" "}
              from this quote? You can undo after if needed.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLineDeleteConfirmIdx(null)}
                className="rounded-lg border border-light-green/50 px-3 py-2 text-sm hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  removeLine(lineDeleteConfirmIdx);
                  setLineDeleteConfirmIdx(null);
                }}
                className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-background hover:bg-rose-800"
              >
                Delete line
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {discountDialog ? (
        <QuoteDiscountDialog
          percent={discountDialog.percent}
          amount={discountDialog.amount}
          amountMode={discountDialog.amountMode}
          methods={discountDialog.methods}
          hasExistingDiscount={discountDialog.hasExistingDiscount}
          currentSubtotal={calc.subtotal}
          lines={form.lineItems.map((line) => ({
            qty: line.qty,
            unitPrice: preTaxUnitPrice(line, form.withGst),
            discountPercent: line.discountPercent ?? 0,
          }))}
          onPercentChange={(percent) =>
            setDiscountDialog((current) =>
              current ? { ...current, percent, amountMode: false } : current
            )
          }
          onAmountChange={(amount) =>
            setDiscountDialog((current) =>
              current ? { ...current, amount } : current
            )
          }
          onAmountModeChange={(amountMode) =>
            setDiscountDialog((current) =>
              current ? { ...current, amountMode } : current
            )
          }
          onMethodsChange={(methods) =>
            setDiscountDialog((current) =>
              current
                ? {
                    ...current,
                    methods,
                    amountMode: methods.method === "lines" ? false : current.amountMode,
                  }
                : current
            )
          }
          onCancel={closeDiscountDialog}
          onClearAll={() => {
            clearAllDiscounts();
            closeDiscountDialog();
          }}
          onApply={() => {
            applyDiscountSelection(
              discountDialog.percent,
              discountDialog.methods,
              discountDialog.amountMode && discountDialog.methods.method === "header"
                ? discountDialog.amount
                : 0
            );
            closeDiscountDialog();
          }}
        />
      ) : null}

      {markupDialog ? (
        <QuoteMarkupDialog
          percent={markupDialog.percent}
          hasExistingMarkup={hasAppliedMarkup}
          lines={form.lineItems.map((line) => ({
            qty: line.qty,
            unitPrice: preTaxUnitPrice(line, form.withGst),
            costPrice: line.costPrice,
          }))}
          onPercentChange={(percent) =>
            setMarkupDialog((current) =>
              current ? { ...current, percent } : current
            )
          }
          onCancel={closeMarkupDialog}
          onClear={() => {
            clearMarkup();
            closeMarkupDialog();
          }}
          onApply={(opts) => {
            applyMarkup(markupDialog.percent, opts);
            closeMarkupDialog();
          }}
        />
      ) : null}

      {unitConfirmOpen ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-dark-primary/40 px-4"
          onClick={() => setUnitConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unit-confirm-title"
            className="w-full max-w-sm rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="unit-confirm-title" className="text-lg font-semibold">
              Remove units?
            </h2>
            <p className="mt-2 text-sm text-mid-green">
              Some clients do not need units on the quotation. This will hide
              Nos, Pcs, and other units from this quote, including the preview
              and PDF. Quantity stays visible.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnitConfirmOpen(false)}
                className="rounded-lg border border-light-green/50 px-3 py-2 text-sm hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm((f) => ({ ...f, showUnit: false }));
                  setUnitConfirmOpen(false);
                }}
                className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary"
              >
                Remove units
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div id="quote-editor-main" className="space-y-3">
            <section
              id="quote-line-table"
              className="min-w-0 scroll-mt-4 rounded-xl bg-white/80 shadow-[0_4px_16px_rgba(11,43,38,0.06)]"
            >
              <div className="flex flex-wrap items-center gap-2 border-b border-light-green/20 bg-white px-3 py-1.5">
                <h2 className="text-sm font-semibold text-dark-primary">
                  Line items
                  <span className="ml-1.5 font-normal text-mid-green">
                    {form.lineItems.length}
                  </span>
                </h2>
                <div className="ml-auto flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={form.withGst}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, withGst: e.target.checked }))
                      }
                    />
                    GST
                  </label>
                  {form.showHsn ? null : (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, showHsn: true }))}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.5} />
                      HSN
                    </button>
                  )}
                  {form.showUnit ? null : (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, showUnit: true }))}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.5} />
                      Unit
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1 text-[11px] text-mid-green">
                    <select
                      value={form.gstMode}
                      aria-label="GST split"
                      onChange={(e) => {
                        const next = e.target.value as QuoteFormState["gstMode"];
                        const warn = gstModeMismatchWarning({
                          withGst: form.withGst,
                          buyerState: form.buyerState,
                          buyerGstin: form.buyerGstin,
                          sellerState,
                          gstMode: next,
                        });
                        if (warn.mismatch && !window.confirm(warn.message)) return;
                        setForm((f) => ({ ...f, gstMode: next }));
                      }}
                      className="h-7 rounded-md border border-light-green/40 bg-background px-1.5 text-xs"
                    >
                      <option value="AUTO">GST auto</option>
                      <option value="CGST_SGST">CGST + SGST</option>
                      <option value="IGST">IGST</option>
                    </select>
                    {form.gstMode === "AUTO" ? (
                      <span>
                        {describeGstAuto(
                          form.buyerState,
                          sellerState,
                          form.buyerGstin
                        )}
                      </span>
                    ) : null}
                  </label>
                  {showVendorCost ? null : (
                    <button
                      type="button"
                      onClick={() => setShowVendorCost(true)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15"
                      title="Show vendor cost prices for each product"
                    >
                      <Wallet className="h-3 w-3" strokeWidth={1.5} />
                      Vendor
                    </button>
                  )}
                  {showMarketplace ? null : (
                    <button
                      type="button"
                      onClick={() => setShowMarketplace(true)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15"
                      title="Show Amazon, Flipkart and IndiaMART prices for each product"
                    >
                      <Store className="h-3 w-3" strokeWidth={1.5} />
                      Marketplace
                    </button>
                  )}
                  {showCatalog ? null : (
                    <button
                      type="button"
                      onClick={() => setShowCatalog(true)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15"
                      title="Show catalog last, offer and MRP for each product"
                    >
                      <Tag className="h-3 w-3" strokeWidth={1.5} />
                      Catalog
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={undoLines}
                    disabled={!canUndo}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-light-green/40 bg-background px-2 text-xs hover:bg-light-green/15 disabled:opacity-40"
                  >
                    <Undo2 className="h-3 w-3" strokeWidth={1.5} />
                    Undo
                  </button>                </div>
              </div>

              <div className="quote-scroll overflow-x-auto pb-1">
              <table
                className="w-full table-fixed border-separate border-spacing-0 text-left text-sm"
                style={{
                  minWidth: `${
                    80 +
                    (form.showUnit ? 5.5 : 0) +
                    [showVendorCost, showMarketplace, showCatalog].filter(Boolean).length * 9
                  }rem`,
                }}
              >
                  <colgroup>
                    <col className="w-[3rem]" />
                    <col />
                    <col />
                    <col className="w-[5.5rem]" />
                    {form.showUnit ? <col className="w-[5.5rem]" /> : null}
                    {showVendorCost ? <col className="w-[9rem]" /> : null}
                    {showMarketplace ? <col className="w-[9rem]" /> : null}
                    {showCatalog ? <col className="w-[9rem]" /> : null}
                    <col className="w-[8.5rem]" />
                    <col className="w-[5.5rem]" />
                    <col className="w-[8rem]" />
                    <col className="w-[5.5rem]" />
                    <col className="w-[8rem]" />
                    <col className="w-[7.5rem]" />
                  </colgroup>
                  <thead className="bg-dark-secondary/[0.04] text-sm uppercase tracking-wide text-dark-primary">
                    <tr>
                      <th className="px-1.5 py-1.5 text-center font-bold">S.No</th>
                      <th className="px-1.5 py-1.5 font-bold">
                        Item Description
                      </th>
                      <th className="px-1.5 py-1.5 font-bold">
                        <span className="inline-flex items-center gap-1">
                          Specification
                          {form.showHsn ? (
                            <>
                              {" "}/ HSN
                              <button
                                type="button"
                                onClick={() => setHsnConfirmOpen(true)}
                                className="inline-flex h-4 w-4 items-center justify-center rounded border border-light-green/50 text-mid-green hover:bg-light-green/20"
                                title="Remove HSN column from quotation"
                                aria-label="Remove HSN column"
                              >
                                <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
                              </button>
                            </>
                          ) : null}
                        </span>
                      </th>
                      <th className="px-1.5 py-1.5 font-bold">Qty</th>
                      {form.showUnit ? (
                        <th className="px-1.5 py-1.5 font-bold">
                          <span className="inline-flex items-center gap-1">
                            Unit
                            <button
                              type="button"
                              onClick={() => setUnitConfirmOpen(true)}
                              className="inline-flex h-4 w-4 items-center justify-center rounded border border-light-green/50 text-mid-green hover:bg-light-green/20"
                              title="Remove units from quotation"
                              aria-label="Remove units from quotation"
                            >
                              <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </button>
                          </span>
                        </th>
                      ) : null}
                      {showVendorCost ? (
                        <th className="px-1.5 py-1.5 font-bold">
                          <span className="inline-flex items-center gap-1">
                            Vendor cost
                            <button
                              type="button"
                              onClick={() => setShowVendorCost(false)}
                              className="inline-flex h-4 w-4 items-center justify-center rounded border border-light-green/50 text-mid-green hover:bg-light-green/20"
                              title="Hide vendor cost"
                              aria-label="Hide vendor cost"
                            >
                              <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </button>
                          </span>
                        </th>
                      ) : null}
                      {showMarketplace ? (
                        <th className="px-1.5 py-1.5 font-bold">
                          <span className="inline-flex items-center gap-1">
                            Marketplace
                            <button
                              type="button"
                              onClick={() => setShowMarketplace(false)}
                              className="inline-flex h-4 w-4 items-center justify-center rounded border border-light-green/50 text-mid-green hover:bg-light-green/20"
                              title="Hide marketplace prices"
                              aria-label="Hide marketplace prices"
                            >
                              <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </button>
                          </span>
                        </th>
                      ) : null}
                      {showCatalog ? (
                        <th className="px-1.5 py-1.5 font-bold">
                          <span className="inline-flex items-center gap-1">
                            Catalog
                            <button
                              type="button"
                              onClick={() => setShowCatalog(false)}
                              className="inline-flex h-4 w-4 items-center justify-center rounded border border-light-green/50 text-mid-green hover:bg-light-green/20"
                              title="Hide catalog prices"
                              aria-label="Hide catalog prices"
                            >
                              <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </button>
                          </span>
                        </th>
                      ) : null}
                      <th className="px-1.5 py-1.5 font-bold">Sell</th>
                      <th className="px-1.5 py-1.5 font-bold" title="Per-product discount %">
                        Disc%
                      </th>
                      <th className="px-1.5 py-1.5 font-bold">Warranty</th>
                      <th className="px-1.5 py-1.5 font-bold">Tax%</th>
                      <th className="px-1.5 py-1.5 text-right font-bold leading-tight">
                        Total
                        {form.withGst ? (
                          <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-mid-green">
                            excl. GST
                          </span>
                        ) : null}
                      </th>
                      <th className="px-1.5 py-1.5">
                        <span className="sr-only">Line actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="pt-2">
                    {form.lineItems.map((line, idx) => (
                      <tr
                        key={line.key}
                        className={`border-t border-light-green/15 hover:bg-light-green/10${
                          idx === 0 ? " scroll-mt-32" : ""
                        }`}
                        onFocusCapture={() => {
                          if (line.productId) setPriceContextProductId(line.productId);
                        }}
                      >
                        <td className="px-1.5 py-1.5 align-top">
                          <div className="flex h-9 items-center justify-center text-sm tabular-nums text-mid-green">
                            {idx + 1}
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <div className="relative">
                            <textarea
                              data-catalog-trigger={idx}
                              value={line.aliasName}
                              onChange={(e) => {
                                updateLine(idx, { aliasName: e.target.value });
                                searchFromItemBox(idx, e.target.value);
                              }}
                              onBlur={(e) => closeSearchOnBlur(e.relatedTarget)}
                              onKeyDown={(e) => {
                                if (searchIdx !== idx) return;
                                if (e.key === "Escape" || e.key === "Tab") {
                                  resetCatalogSearch();
                                } else if (e.key === "ArrowDown") {
                                  const first = document.querySelector<HTMLButtonElement>(
                                    "[data-catalog-results] button"
                                  );
                                  if (!first) return;
                                  e.preventDefault();
                                  first.focus();
                                }
                              }}
                              rows={Math.min(
                                8,
                                Math.max(
                                  1,
                                  line.aliasName.split(/\n/).length,
                                  Math.ceil(line.aliasName.length / 28)
                                )
                              )}
                              aria-label={`Item name, line ${idx + 1}`}
                              className={lineTextarea}
                              placeholder="Type to search catalog"
                              title={
                                line.catalogName
                                  ? `On quote · catalog: ${line.catalogName}`
                                  : "Shown as the product name on the quotation"
                              }
                            />
                            {line.productId ? (
                              <button
                                type="button"
                                onClick={() => openMappedProductDetail(idx)}
                                className="mt-1 block max-w-full truncate rounded px-1 py-0.5 text-left text-[11px] text-mid-green underline-offset-2 hover:bg-light-green/20 hover:underline"
                                title="Open catalog product details (internal only — not on preview, PDF, or email)"
                              >
                                Catalog:{" "}
                                {catalogProductRefLabel({
                                  sourceProductId: line.catalogSourceId,
                                  code: line.catalogCode,
                                  name: line.catalogName,
                                })}
                              </button>
                            ) : line.customItem ? (
                              <p className="mt-1 px-1 text-[11px] text-mid-green">
                                Custom line — not in the catalog
                              </p>
                            ) : (
                              <p className="mt-1 px-1 text-[11px] text-mid-green">
                                Not in catalog
                              </p>
                            )}
                            {!line.productId && !line.customItem && line.aliasName.trim() ? (
                              <div className="mt-1 rounded-md border border-light-green/40 bg-light-green/10 px-2 py-1 text-[11px] text-dark-primary">
                                <p>No catalog product picked yet.</p>
                                <button
                                  type="button"
                                  className="mt-1 font-medium text-mid-green underline"
                                  onClick={() => updateLine(idx, { customItem: true })}
                                >
                                  Mark as custom line
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <textarea
                            value={line.description}
                            onChange={(e) =>
                              updateLine(idx, { description: e.target.value })
                            }
                            rows={Math.min(
                              8,
                              Math.max(
                                1,
                                line.description.split(/\n/).length,
                                Math.ceil(line.description.length / 28)
                              )
                            )}
                            aria-label={`Description, line ${idx + 1}`}
                            className={lineTextarea}
                            placeholder="Description"
                            title="Fetched from the product; edit as needed for this quote"
                          />
                          {form.showHsn ? (
                            <>
                              <label className="mt-1 flex items-center gap-1 px-2 text-xs text-mid-green">
                                HSN:
                                <input
                                  data-line-field={`hsn-${idx}`}
                                  value={line.hsnCode || ""}
                                  inputMode="numeric"
                                  aria-label={`HSN, line ${idx + 1}`}
                                  aria-invalid={Boolean(hsnFieldError(line.hsnCode || "")) || undefined}
                                  onChange={(e) =>
                                    updateLine(idx, { hsnCode: sanitizeHsnInput(e.target.value) })
                                  }
                                  className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent p-0 text-xs leading-5 tabular-nums text-dark-primary outline-none hover:border-light-green/60 focus:border-mid-green"
                                  placeholder="Add code"
                                  title="HSN shown on the quotation (click to edit)"
                                />
                              </label>
                              {hsnFieldError(line.hsnCode || "") ? (
                                <p className="mt-0.5 px-2 text-[10px] text-red-700">
                                  {hsnFieldError(line.hsnCode || "")}
                                </p>
                              ) : null}
                            </>
                          ) : null}
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <LineQtyInput
                            value={line.qty}
                            unit={line.unit}
                            className={numInput}
                            ariaLabel={`Quantity, line ${idx + 1}`}
                            fieldId={`qty-${idx}`}
                            onDraftChange={bumpLineDraft}
                            onCommit={(qty) => updateLine(idx, { qty })}
                          />
                        </td>
                        {form.showUnit ? (
                        <td className="px-1.5 py-1.5 align-top">
                          <select
                            value={normalizeQuoteUnit(line.unit)}
                            onChange={(e) =>
                              updateLine(idx, { unit: e.target.value })
                            }
                            className={compactSelect}
                            title="Unit"
                          >
                            {quoteUnitOptions(line.unit).map((u) => (
                              <option key={u.value} value={u.value}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        ) : null}
                        {showVendorCost ? (
                        <td className="px-1.5 py-1.5 align-top">
                          <QuoteLineVendorCostCell
                            line={line}
                            selectClassName={`${cellInput} px-1 text-[11px] text-mid-green`}
                            onChooseCost={(quote) =>
                              updateLine(idx, {
                                costPrice: quote.unitPrice,
                                costVendorName: quote.vendorName,
                              })
                            }
                            onUseAsSell={(quote) =>
                              updateLine(idx, {
                                unitPrice: quote.unitPrice,
                                costPrice: quote.unitPrice,
                                costVendorName: quote.vendorName,
                              })
                            }
                          />
                        </td>
                        ) : null}
                        {showMarketplace ? (
                        <td className="px-1.5 py-1.5 align-top">
                          <MarketplacePriceStack
                            loading={
                              marketplaceByQuery[
                                marketplaceQueryFromText(
                                  line.catalogName,
                                  line.aliasName,
                                  line.description
                                )
                              ]?.loading
                            }
                            prices={
                              marketplaceByQuery[
                                marketplaceQueryFromText(
                                  line.catalogName,
                                  line.aliasName,
                                  line.description
                                )
                              ]?.prices
                            }
                            onPick={(price) => updateLine(idx, { unitPrice: price })}
                          />
                        </td>
                        ) : null}
                        {showCatalog ? (
                        <td className="px-1.5 py-1.5 align-top">
                          <CatalogPriceStack
                            loading={
                              line.productId
                                ? catalogByProductId[line.productId]?.loading
                                : false
                            }
                            prices={
                              line.productId
                                ? catalogByProductId[line.productId]?.prices
                                : null
                            }
                            onPick={(price) => updateLine(idx, { unitPrice: price })}
                          />
                        </td>
                        ) : null}
                        <td className="px-1.5 py-1.5 align-top">
                          <div>
                          <CalcMoneyInput
                            value={line.unitPrice}
                            max={MAX_QUOTE_SELL_PRICE}
                            dataLineField={`price-${idx}`}
                            onDraftChange={bumpLineDraft}
                            onCommit={(unitPrice) => {
                              setNotice("");
                              updateLine(idx, { unitPrice });
                            }}
                            zeroPriceWarning={QUOTE_LINE_ZERO_PRICE_WARNING}
                            className={moneyInput}
                            title="Sell price on the quotation"
                            aria-label={`Sell price, line ${idx + 1}`}
                          />
                          {form.withGst ? (
                            <label
                              className="mt-1 flex cursor-pointer items-center gap-1 text-[10px] leading-snug text-dark-primary"
                              title="Tick if this price already includes all taxes"
                            >
                              <input
                                type="checkbox"
                                className="h-3.5 w-3.5 shrink-0 accent-mid-green"
                                checked={Boolean(line.taxInclusive)}
                                onChange={(e) => {
                                  setNotice("");
                                  updateLine(idx, { taxInclusive: e.target.checked });
                                }}
                                aria-label={`Price includes tax, line ${idx + 1}`}
                              />
                              Incl. tax
                            </label>
                          ) : null}
                          {form.withGst && line.taxInclusive && line.unitPrice > 0 ? (
                            <div className="text-[10px] leading-snug text-mid-green">
                              {formatMoney(preTaxUnitPrice(line, true))} + {line.taxRate}% GST
                            </div>
                          ) : null}
                          {(() => {
                            const margin = lineMarginNet(
                              preTaxUnitPrice(line, form.withGst),
                              line.discountPercent,
                              line.costPrice
                            );
                            const last = line.catalogLastPrice;
                            const suggest =
                              !(line.unitPrice > 0) && last != null && last > 0
                                ? { price: last, source: "last price" }
                                : !(line.unitPrice > 0) &&
                                    line.costPrice != null &&
                                    line.costPrice > 0
                                  ? { price: line.costPrice, source: "vendor cost" }
                                  : null;
                            return (
                              <div className="mt-0.5 space-y-0.5 text-[10px] leading-snug text-mid-green">
                                <div>
                                  {line.costPrice == null
                                    ? "Cost: no cost"
                                    : `Cost ${formatMoney(line.costPrice)}`}
                                  {margin.missing
                                    ? " · Margin —"
                                    : ` · Margin ${formatMoney(margin.amount)}${
                                        margin.percent != null ? ` (${margin.percent}%)` : ""
                                      }`}
                                </div>
                                {suggest ? (
                                  <button
                                    type="button"
                                    className="underline"
                                    onClick={() =>
                                      updateLine(idx, { unitPrice: suggest.price })
                                    }
                                  >
                                    Use {suggest.source} {formatMoney(suggest.price)}
                                  </button>
                                ) : null}
                              </div>
                            );
                          })()}
                          </div>
                          {clampDiscountPercent(line.discountPercent ?? 0) > 0 ? (
                            <span className="mt-0.5 block text-[10px] tabular-nums text-mid-green">
                              Net{" "}
                              {formatMoney(
                                effectiveUnitPrice(
                                  line.unitPrice,
                                  line.discountPercent
                                )
                              )}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <LineDiscountInput
                            value={line.discountPercent ?? 0}
                            onDraftChange={bumpLineDraft}
                            onCommit={(discountPercent) => {
                              updateLine(idx, { discountPercent });
                            }}
                            onFlushAutosave={flushPendingAutosave}
                            className={numInput}
                            ariaLabel={`Discount percent, line ${idx + 1}`}
                            fieldId={`disc-${idx}`}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={9999}
                                step={1}
                                value={(line.warrantyQty ?? 0) > 0 ? line.warrantyQty : ""}
                                placeholder="—"
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  updateLine(idx, {
                                    warrantyQty:
                                      raw.trim() === ""
                                        ? 0
                                        : clampWarrantyQty(Number(raw)),
                                  });
                                }}
                                className={`${numInput} min-w-0 flex-1 px-1`}
                                title={
                                  (line.warrantyQty ?? 0) > 0
                                    ? "Warranty duration"
                                    : "Warranty not specified"
                                }
                                aria-label={`Warranty duration, line ${idx + 1}`}
                              />
                              <select
                                value={normalizeWarrantyUnit(line.warrantyUnit)}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    warrantyUnit: e.target.value as WarrantyUnit,
                                  })
                                }
                                className={`${compactSelect} min-w-0 flex-1`}
                                title={
                                  WARRANTY_UNITS.find(
                                    (unit) =>
                                      unit.value ===
                                      normalizeWarrantyUnit(line.warrantyUnit)
                                  )?.label || "Warranty unit"
                                }
                                aria-label="Warranty unit"
                              >
                                {WARRANTY_UNITS.map((unit) => (
                                  <option key={unit.value} value={unit.value}>
                                    {unit.value === "years"
                                      ? "Yrs"
                                      : unit.value === "months"
                                        ? "Mos"
                                        : "Days"}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <select
                              value={normalizeWarrantyService(line.warrantyService)}
                              onChange={(e) =>
                                updateLine(idx, {
                                  warrantyService: e.target
                                    .value as WarrantyService,
                                })
                              }
                              className={compactSelect}
                              title="Warranty service type"
                              aria-label="Warranty service type"
                            >
                              {WARRANTY_SERVICES.map((service) => (
                                <option key={service.value || "none"} value={service.value}>
                                  {service.value === "both"
                                    ? "Both"
                                    : service.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 align-top">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            data-line-field={`tax-${idx}`}
                            value={line.taxRate}
                            aria-label={`Tax rate, line ${idx + 1}`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw.trim() === "") return;
                              const next = Number(raw);
                              if (!Number.isFinite(next) || next < 0) return;
                              updateLine(idx, { taxRate: next });
                            }}
                            className={numInput}
                          />
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right align-top text-sm font-semibold tabular-nums text-dark-primary">
                          <div className="flex h-9 items-center justify-end">{formatMoney(calc.lineTotals[idx] ?? 0)}</div>
                          {form.withGst ? (
                            <div className="text-[10px] font-normal normal-case tracking-normal text-mid-green">
                              excl. GST
                            </div>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 align-top">
                          <div className="flex h-9 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveLine(idx, -1)}
                              disabled={idx === 0}
                              className="rounded p-1 text-mid-green hover:bg-light-green/30 disabled:opacity-30"
                              aria-label={`Move line ${idx + 1} up`}
                            >
                              <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveLine(idx, 1)}
                              disabled={idx === form.lineItems.length - 1}
                              className="rounded p-1 text-mid-green hover:bg-light-green/30 disabled:opacity-30"
                              aria-label={`Move line ${idx + 1} down`}
                            >
                              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateLine(idx)}
                              className="rounded p-1 text-mid-green hover:bg-light-green/30"
                              aria-label={`Duplicate line ${idx + 1}`}
                            >
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setLineDeleteConfirmIdx(idx)}
                              className="rounded p-1 text-mid-green hover:bg-light-green/30"
                              disabled={form.lineItems.length <= 1}
                              aria-label={`Remove line ${idx + 1}`}
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-light-green/20 px-3 py-2">
                <button
                  type="button"
                  onClick={addLine}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-mid-green/60 bg-light-green/10 text-sm font-semibold text-mid-green hover:border-mid-green hover:bg-light-green/25"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.25} />
                  Add line
                </button>
              </div>

              <div
                id="quote-commercial"
                className="grid gap-2 border-t border-light-green/20 px-3 py-2 sm:grid-cols-3"
              >
                <label className="block text-xs">
                  <span className="mb-0.5 block text-mid-green">Payment terms</span>
                  <input
                    value={commercial.paymentTerms}
                    onChange={(e) => updateCommercial({ paymentTerms: e.target.value })}
                    onBlur={commitCommercialFields}
                    className={field}
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-0.5 block text-mid-green">
                    Validity {commercial.validity.trim() ? "" : "· not specified"}
                  </span>
                  <input
                    value={commercial.validity}
                    placeholder="Not specified"
                    onChange={(e) => updateCommercial({ validity: e.target.value })}
                    onBlur={commitCommercialFields}
                    aria-invalid={commercialValidityError ? true : undefined}
                    className={`${field} ${
                      commercialValidityError
                        ? "border-[1.5px] border-red-600"
                        : ""
                    }`}
                  />
                  {commercialValidityError ? (
                    <span className="mt-1 block text-xs text-red-700">
                      {commercialValidityError}
                    </span>
                  ) : null}
                </label>
                <label className="block text-xs">
                  <span className="mb-0.5 block text-mid-green">
                    Delivery {commercial.delivery.trim() ? "" : "· not specified"}
                  </span>
                  <input
                    value={commercial.delivery}
                    placeholder="Not specified"
                    onChange={(e) => updateCommercial({ delivery: e.target.value })}
                    onBlur={commitCommercialFields}
                    className={field}
                  />
                </label>
                {deliveryAsk && !commercial.delivery.trim() ? (
                  <button
                    type="button"
                    className="text-left text-xs text-mid-green underline sm:col-span-3"
                    onClick={() => updateCommercial({ delivery: deliveryAsk.label })}
                  >
                    RFQ asks for {deliveryAsk.label} — apply to delivery
                  </button>
                ) : null}
                {warrantyAsk ? (
                  <button
                    type="button"
                    className="text-left text-xs text-mid-green underline sm:col-span-3"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        lineItems: f.lineItems.map((line) =>
                          (line.warrantyQty ?? 0) > 0
                            ? line
                            : {
                                ...line,
                                warrantyQty: warrantyAsk.qty,
                                warrantyUnit: warrantyAsk.unit,
                                warrantyService: warrantyAsk.service,
                              }
                        ),
                      }));
                    }}
                  >
                    RFQ asks for {warrantyAsk.qty} {warrantyAsk.unit}
                    {warrantyAsk.service ? ` ${warrantyAsk.service}` : ""} — apply to
                    lines that are not specified
                  </button>
                ) : null}
              </div>
              <div className="flex flex-col gap-4 border-t border-light-green/20 px-3 py-2 max-[480px]:overflow-x-hidden sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-3">
                <div className="flex min-w-0 w-full max-w-full flex-col gap-2 sm:flex-1">
                  <QuoteProductPriceContext
                    key={priceContextProductId ?? "none"}
                    productId={priceContextProductId}
                    loading={priceContextQuery.isFetching}
                    data={
                      priceContextQuery.isSuccess
                        ? (priceContextQuery.data ?? null)
                        : null
                    }
                    error={
                      priceContextQuery.error instanceof Error
                        ? priceContextQuery.error.message
                        : null
                    }
                  />
                  <div className="flex flex-wrap items-end gap-2">
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Markup
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={openMarkupDialog}
                        className={`${chargeInput} inline-flex min-w-[7.25rem] items-center justify-between gap-1.5 px-2.5 hover:border-mid-green`}
                        title="Edit trader markup on cost into sell prices"
                      >
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="h-3 w-3 text-mid-green" strokeWidth={2} />
                          <span className="tabular-nums">
                            {hasAppliedMarkup
                              ? `${appliedMarkupPercent}%`
                              : "Select"}
                          </span>
                        </span>
                      </button>
                      {hasAppliedMarkup ? (
                        <button
                          type="button"
                          onClick={clearMarkup}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-light-green/35 text-mid-green hover:bg-light-green/20"
                          title="Clear markup"
                          aria-label="Clear markup"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      ) : null}
                    </div>
                    {hasAppliedMarkup ? (
                      <span className="mt-0.5 block max-w-[11rem] text-[10px] leading-snug text-mid-green">
                        Built into sell prices · click to edit
                      </span>
                    ) : null}
                  </div>
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Amount
                    </span>
                    <div
                      className={`${chargeInput} flex h-8 w-[6.5rem] items-center justify-end bg-light-green/10 px-2.5 text-sm tabular-nums text-dark-primary`}
                      aria-readonly="true"
                    >
                      {hasAppliedMarkup && vendorCostTotal > 0
                        ? formatMoney(Math.max(0, markupTotal))
                        : "—"}
                    </div>
                  </div>
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Discount
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={openDiscountDialog}
                        className={`${chargeInput} inline-flex min-w-[7.25rem] items-center justify-between gap-1.5 px-2.5 hover:border-mid-green`}
                        title="Edit whole quote and/or per-product discount"
                      >
                        <span className="inline-flex items-center gap-1">
                          <Percent className="h-3 w-3 text-mid-green" strokeWidth={2} />
                          <span className="tabular-nums">
                            {form.discountPercent > 0
                              ? `${form.discountPercent}% quote`
                              : form.discountAmount > 0
                                ? formatMoney(form.discountAmount)
                                : hasAnyLineDiscount
                                ? appliedLineDiscountPercent
                                  ? `${appliedLineDiscountPercent}% lines`
                                  : "Mixed lines"
                                : "Select"}
                          </span>
                        </span>
                      </button>
                      {form.discountPercent > 0 ||
                      form.discountAmount > 0 ||
                      hasAnyLineDiscount ? (
                        <button
                          type="button"
                          onClick={clearAllDiscounts}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-light-green/35 text-mid-green hover:bg-light-green/20"
                          title="Remove discount"
                          aria-label="Remove discount"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      ) : null}
                    </div>
                    {form.discountPercent > 0 ? (
                      <span className="mt-0.5 block max-w-[11rem] text-[10px] leading-snug text-mid-green">
                        Whole quote only · click to edit
                      </span>
                    ) : hasAnyLineDiscount ? (
                      <span className="mt-0.5 block max-w-[11rem] text-[10px] leading-snug text-mid-green">
                        Per product only · click to edit
                      </span>
                    ) : null}
                  </div>
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Amount
                    </span>
                    <div
                      className={`${chargeInput} flex h-8 w-[6.5rem] items-center justify-end bg-light-green/10 px-2.5 text-sm tabular-nums text-dark-primary`}
                      aria-readonly="true"
                    >
                      {calc.discountAmount > 0
                        ? formatMoney(calc.discountAmount)
                        : "—"}
                    </div>
                  </div>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Freight
                    </span>
                    <input
                      inputMode="decimal"
                      autoComplete="off"
                      value={footerNumericDrafts.deliveryCharge}
                      onChange={(e) => {
                        const draft = e.target.value;
                        setFooterNumericDrafts((d) => ({
                          ...d,
                          deliveryCharge: draft,
                        }));
                        if (quoteFooterNumericFieldError(draft)) return;
                        const next = parseProductNonNegativeNumber(draft);
                        deliveryChargeCommittedRef.current = next;
                        setForm((f) => ({
                          ...f,
                          deliveryCharge: next,
                          manualOverrides: {
                            ...f.manualOverrides,
                            deliveryCharge: false,
                          },
                        }));
                      }}
                      className={`${chargeInput} w-[6.5rem]`}
                      aria-invalid={
                        quoteFooterNumericFieldError(
                          footerNumericDrafts.deliveryCharge
                        ) != null
                      }
                    />
                    {quoteFooterNumericFieldError(
                      footerNumericDrafts.deliveryCharge
                    ) ? (
                      <span className="mt-0.5 block text-[10px] text-red-600">
                        {quoteFooterNumericFieldError(
                          footerNumericDrafts.deliveryCharge
                        )}
                      </span>
                    ) : null}
                  </label>
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Amount
                    </span>
                    <div
                      className={`${chargeInput} flex h-8 w-[6.5rem] items-center justify-end bg-light-green/10 px-2.5 text-sm tabular-nums text-dark-primary`}
                      aria-readonly="true"
                    >
                      {calc.deliveryCharge > 0
                        ? formatMoney(calc.deliveryCharge)
                        : "—"}
                    </div>
                  </div>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">Other tax</span>
                    <input
                      value={form.otherTaxLabel}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, otherTaxLabel: e.target.value }))
                      }
                      className={`${field} w-[6rem]`}
                      placeholder="TCS"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Value
                    </span>
                    <input
                      inputMode="decimal"
                      autoComplete="off"
                      value={footerNumericDrafts.otherTaxAmount}
                      onChange={(e) => {
                        const draft = e.target.value;
                        setFooterNumericDrafts((d) => ({
                          ...d,
                          otherTaxAmount: draft,
                        }));
                        if (quoteFooterNumericFieldError(draft)) return;
                        const next = parseProductNonNegativeNumber(draft);
                        otherTaxCommittedRef.current = next;
                        setForm((f) => ({
                          ...f,
                          otherTaxAmount: next,
                          manualOverrides: {
                            ...f.manualOverrides,
                            otherTaxAmount: false,
                          },
                        }));
                      }}
                      className={`${chargeInput} w-[6.5rem]`}
                      title="Other tax value applied to the quote"
                      aria-invalid={
                        quoteFooterNumericFieldError(
                          footerNumericDrafts.otherTaxAmount
                        ) != null
                      }
                    />
                    {quoteFooterNumericFieldError(
                      footerNumericDrafts.otherTaxAmount
                    ) ? (
                      <span className="mt-0.5 block text-[10px] text-red-600">
                        {quoteFooterNumericFieldError(
                          footerNumericDrafts.otherTaxAmount
                        )}
                      </span>
                    ) : null}
                  </label>
                  <div className="block">
                    <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-mid-green">
                      Amount
                    </span>
                    <div
                      className={`${chargeInput} flex h-8 w-[6.5rem] items-center justify-end bg-light-green/10 px-2.5 text-sm tabular-nums text-dark-primary`}
                      aria-readonly="true"
                    >
                      {calc.otherTaxAmount > 0
                        ? formatMoney(calc.otherTaxAmount)
                        : "—"}
                    </div>
                  </div>
                  </div>
                </div>
                <div className="w-full min-w-0 space-y-1.5 text-sm sm:min-w-[18rem] sm:max-w-md sm:flex-none">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-mid-green">Totals</span>
                    {hasOverrides ? (
                      <button
                        type="button"
                        onClick={resetCalculations}
                        className="inline-flex items-center gap-1 text-xs text-mid-green hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                        Reset
                      </button>
                    ) : null}
                  </div>
                  {vendorCostTotal > 0 ? (
                    <>
                      <div className="flex justify-between text-mid-green">
                        <span>Vendor cost</span>
                        <span className="tabular-nums font-medium">{formatMoney(vendorCostTotal)}</span>
                      </div>
                      <div className="flex justify-between text-mid-green">
                        <span>Margin vs cost</span>
                        <span className="tabular-nums font-medium">
                          {formatMoney(marginVsCostTotal)}
                        </span>
                      </div>
                      {hasAppliedMarkup ? (
                        <div className="flex justify-between text-mid-green">
                          <span>Markup {appliedMarkupPercent}%</span>
                          <span className="tabular-nums font-medium">
                            +{formatMoney(Math.max(0, markupTotal))}
                          </span>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  <div className="flex justify-between">
                    <span>
                      {form.withGst ? "Subtotal excl. GST" : "Subtotal"}
                    </span>
                    <span className="tabular-nums font-medium">
                      {formatMoney(calc.subtotal)}
                    </span>
                  </div>
                  {calc.discountAmount > 0 ? (
                    <div className="flex justify-between text-mid-green">
                      <span>Discount</span>
                      <span className="tabular-nums font-medium">-{formatMoney(calc.discountAmount)}</span>
                    </div>
                  ) : null}
                  {calc.deliveryCharge > 0 ? (
                    <div className="flex justify-between">
                      <span>Freight</span>
                      <span className="tabular-nums font-medium">
                        {formatMoney(calc.deliveryCharge)}
                      </span>
                    </div>
                  ) : null}
                  {form.withGst && calc.gstSplit === "CGST_SGST" ? (
                    <>
                      <div className="flex justify-between">
                        <span>CGST</span>
                        <span className="tabular-nums font-medium">{formatMoney(calc.cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>SGST</span>
                        <span className="tabular-nums font-medium">{formatMoney(calc.sgstAmount)}</span>
                      </div>
                    </>
                  ) : null}
                  {form.withGst && calc.gstSplit === "IGST" ? (
                    <div className="flex justify-between">
                      <span>IGST</span>
                      <span className="tabular-nums font-medium">{formatMoney(calc.igstAmount)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 rounded-md bg-dark-secondary px-3 py-2 text-background">
                    <span className="text-sm font-semibold">
                      {form.withGst ? "Grand total incl. GST" : "Grand total"}
                    </span>
                    <span
                      aria-label={form.withGst ? "Grand total incl. GST" : "Grand total"}
                      className="text-right text-lg font-bold tabular-nums text-background"
                    >
                      {formatMoney(calc.grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </section>
      </div>

    </form>
  );

  if (!requirementContext) return formBody;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      {formBody}
      <div className="lg:sticky lg:top-3 lg:self-start lg:max-h-[calc(100vh-5rem)]">
        <QuoteRequirementSidebar
          context={{
            ...requirementContext,
            rawText: requirementContext.rawText?.trim() || deferredRequirementRawText,
          }}
        />
      </div>
    </div>
  );
}

function LineDiscountInput({
  value,
  onCommit,
  onDraftChange,
  onFlushAutosave,
  className,
  ariaLabel,
  fieldId,
}: {
  value: number;
  onCommit: (discountPercent: number) => void;
  onDraftChange?: () => void;
  onFlushAutosave?: () => void;
  className?: string;
  ariaLabel: string;
  fieldId: string;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() =>
    value > 0 ? String(value) : ""
  );
  const [syncedValue, setSyncedValue] = useState(value);
  const [inlineError, setInlineError] = useState("");
  const skipBlurCommitRef = useRef(false);
  if (!focused && value !== syncedValue) {
    setSyncedValue(value);
    setText(value > 0 ? String(value) : "");
    setInlineError("");
  }

  function commitDraft() {
    const result = resolveQuoteLineDiscountInput(text, value);
    if (!result.ok) {
      setText(value > 0 ? String(value) : "");
      setInlineError(quoteLineInlineErrorAfterCommit(result));
      return;
    }
    setInlineError("");
    if (result.value !== value) onCommit(result.value);
    onFlushAutosave?.();
  }

  return (
    <div className="min-w-0">
      <input
        data-line-field={fieldId}
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        aria-invalid={
          inlineError
            ? true
            : focused && quoteLineDiscountDraftError(text)
              ? true
              : undefined
        }
        className={className}
        value={focused ? text : value > 0 ? String(value) : ""}
        placeholder="0"
        title="Per-product discount % (editable)"
        onFocus={() => {
          setFocused(true);
          setInlineError("");
          setText(value > 0 ? String(value) : "");
        }}
        onChange={(e) => {
          const raw = e.target.value;
          const nextDraft = sanitizeQuoteLineDiscountDraft(raw);
          if (nextDraft === null) return;
          const draftError = quoteLineDiscountDraftError(nextDraft);
          setInlineError(draftError ?? "");
          setText(nextDraft);
          onDraftChange?.();
        }}
        onBlur={() => {
          setFocused(false);
          if (skipBlurCommitRef.current) {
            skipBlurCommitRef.current = false;
            return;
          }
          commitDraft();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          skipBlurCommitRef.current = true;
          setFocused(false);
          commitDraft();
          e.currentTarget.blur();
        }}
      />
      {inlineError || (focused && quoteLineDiscountDraftError(text)) ? (
        <p className="mt-0.5 text-[10px] leading-snug text-red-700">
          {inlineError || quoteLineDiscountDraftError(text)}
        </p>
      ) : null}
    </div>
  );
}

export function LineQtyInput({
  value,
  unit,
  onCommit,
  onDraftChange,
  className,
  ariaLabel,
  fieldId,
}: {
  value: number;
  unit?: string;
  onCommit: (qty: number) => void;
  onDraftChange?: () => void;
  className?: string;
  ariaLabel: string;
  fieldId: string;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(String(value));
  const [syncedValue, setSyncedValue] = useState(value);
  const [inlineError, setInlineError] = useState("");
  const skipBlurCommitRef = useRef(false);
  if (!focused && value !== syncedValue) {
    setSyncedValue(value);
    setText(Number.isFinite(value) ? String(value) : "");
    setInlineError("");
  }

  function commitDraft() {
    const result = resolveQuoteLineQtyInput(text, value);
    if (!result.ok) {
      setText(String(value));
      setInlineError(quoteLineInlineErrorAfterCommit(result));
      return;
    }
    setInlineError("");
    if (result.value !== value) onCommit(result.value);
  }

  const fractionalDiscreteWarning =
    !inlineError && hasFractionalDiscreteQuantity(value, unit);

  return (
    <div className="min-w-0">
      <input
        data-line-field={fieldId}
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        aria-invalid={inlineError ? true : undefined}
        className={
          fractionalDiscreteWarning
            ? `${className ?? ""} border-amber-400/80 ring-1 ring-amber-300/60`.trim()
            : className
        }
        value={focused ? text : String(value)}
        onFocus={() => {
          setFocused(true);
          setInlineError("");
          setText(String(value));
        }}
        onChange={(e) => {
          const raw = e.target.value;
          if (/[a-z]/i.test(raw)) {
            setInlineError("Quantity must be a number");
            return;
          }
          const nextDraft = sanitizeQuoteLineQtyDraft(raw);
          if (nextDraft === null) return;
          setInlineError("");
          setText(nextDraft);
          onDraftChange?.();
        }}
        onBlur={() => {
          setFocused(false);
          if (skipBlurCommitRef.current) {
            skipBlurCommitRef.current = false;
            return;
          }
          commitDraft();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          skipBlurCommitRef.current = true;
          setFocused(false);
          commitDraft();
          e.currentTarget.blur();
        }}
      />
      {inlineError ? (
        <p className="mt-0.5 text-[10px] leading-snug text-red-700">{inlineError}</p>
      ) : fractionalDiscreteWarning ? (
        <p className="mt-0.5 text-[10px] leading-snug text-amber-800">
          Count units are usually whole numbers
        </p>
      ) : null}
    </div>
  );
}
