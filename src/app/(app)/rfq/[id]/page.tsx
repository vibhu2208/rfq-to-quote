"use client";

import Link from "next/link";
import { SectionNotFound } from "@/components/section-not-found";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  fetchInventoryBalancesMap,
  fetchRfqMatches,
  rfqKeys,
  stableSortedProductIdsKey,
  type RfqMatchesPayload,
} from "@/lib/rfq/query";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import {
  Check,
  ChevronDown,
  Mail,
  MessageCircle,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { StatusBadge, Money } from "@/components/ui";
import { ProductLastPriceInput } from "@/components/product-last-price-input";
import { AddCatalogProductDialog } from "@/components/add-catalog-product-dialog";
import {
  ProductStockCell,
  RfqProductSearch,
  useInventoryMap,
  type PickableProduct,
} from "@/components/rfq-product-picker";
import { extractRfqItems, parseQuantityFromDescription } from "@/lib/rfq-items";
import { collectRfqWorkspaceProductIds } from "@/lib/rfq-inventory-ids";
import { asAddedLinesFromSelections } from "@/lib/rfq-added-lines";
import { buildRfqProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";
import { patchRfqProductSelections } from "@/lib/rfq-product-selections-save";
import {
  clearRfqVendorMatchClientCache,
  readRfqVendorMatchClientCache,
  rfqVendorMatchClientCacheToken,
  writeRfqVendorMatchClientCache,
} from "@/lib/rfq-vendor-match-client-cache";
import { reparseManualLinesWarning } from "@/lib/rfq-reparse";
import {
  reconcileHeuristicParseSummary,
  resolveRfqWorkspaceRequirementsForDisplay,
  rfqMatchesCardProductCount,
  rfqRequestedProductsCardCopy,
  rfqRequestedProductsModalEmptyBody,
  rfqRequestedProductsModalSubtitle,
  rfqWorkspaceCatalogMatchCount,
  rfqWorkspaceMatchCardSubtitle,
} from "@/lib/rfq-requested-products-display";
import { useToast } from "@/components/app-toast";
import { clearRfqConvertQuoteBusy } from "@/lib/rfq-convert-quote-busy";
import { rfqConvertQuoteClickable } from "@/lib/rfq-convert-gate";
import {
  productKeyForLine,
  resolveLineCategory,
} from "@/lib/vendor-match";
import { leadRequirementRawTextForDisplay } from "@/lib/leads/extracted-rfq-display";
import { formatProductKeyDisplayLabel } from "@/lib/product-key-display";
import { LEAD_STAGE_LABELS } from "@/lib/leads/constants";
import { formatLeadCompactTimestamp } from "@/components/leads/leads-workbench-helpers";
import { catalogBindingLooksMismatched } from "@/lib/product-match";
import {
  vendorCostTotal,
  vendorPricedLineNumbers,
  vendorUnitCostForLine,
  vendorsWithPriceForLine,
} from "@/lib/vendor-line-price";
import {
  countVendorMatchesForRfqLine,
  filterVendorMatchesForRfqLine,
  formatVendorMatchedLinesLabel,
  rfqVendorPanelNeedsLineScopeToggle,
  vendorDisplayMatchedLineNumbers,
} from "@/lib/rfq-vendor-line-filter";
import type { CatalogRequirementInput } from "@/lib/catalog-product-draft";
import {
  CONVERT_QUOTE_FAILED_MESSAGE,
  parseApiJson,
  userFacingConvertQuoteError,
  userFacingFetchError,
  userFacingParseError,
} from "@/lib/fetch-error";
import {
  displayCatalogComparator,
  listingRelevantToQuery,
  lowestPositivePrice,
  relevantListings,
} from "@/lib/marketplace/relevance";
import {
  buildLegacyLineSelectionContexts,
  confirmedLineNumbers,
  mergeSelectionSourceWithSaved,
  pickConfirmedLineSelection,
  type LineSelectionSource,
} from "@/lib/rfq-line-selection";
import {
  MATCH_SCORE_TITLE,
  acceptHighConfidenceSelections,
  previewStrongMatchesForAccept,
  type StrongMatchPreviewRow,
  extractCommercialAsks,
  mergeAddedRequirementLines,
  reconcileSettledLineSelection,
  requirementMatchText,
  restoreVisibleLineSelection,
  sortMatchesForWorkspace,
  visibleSuggestions,
  rfqRequirementsMissingFromProductPanel,
  workspaceLineSelectionKind,
  workspaceSelectionCounts,
} from "@/lib/rfq-workspace";
import { structureEmailBodyForDisplay } from "@/lib/email-text";
import { catalogSellPrice } from "@/lib/product-price-calc";
import {
  catalogProductHasListPrice,
  resolveGlobalCatalogPickTargetLine,
  rfqLineHasPricedCatalogPick,
} from "@/lib/rfq-workspace-catalog-pick";
import { filterPersistedLineExtras, pruneManualExtrasAfterLineUnselect } from "@/lib/rfq-extra-matches";
import {
  clearRecoreDraft,
  clearRecoreDraftsForRfq,
  filterDraftLineNumbers,
  loadRecoreDraft,
  saveRecoreDraft,
  type RecoreChannel,
} from "@/lib/recore-draft";
import {
  dedupeRecoreContacts,
  resolveRecoreContactIds,
} from "@/lib/vendor-outreach-contacts";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import {
  rfqLinkedQuoteDisplayDate,
  rfqLinkedQuoteGrandTotalNumber,
} from "@/lib/rfq-linked-quote-row";

function EmailBodyText({
  body,
  className = "whitespace-pre-wrap font-sans text-sm leading-relaxed text-dark-primary",
}: {
  body: string;
  className?: string;
}) {
  const structured = structureEmailBodyForDisplay(body);
  return <pre className={className}>{structured}</pre>;
}

type ProductMatch = {
  score: number;
  matchedTokens: string[];
  product: {
    id: string;
    code: string;
    name: string;
    description: string;
    unit: string;
    offerPrice: number;
    lastPrice?: number | null;
    taxRate: number;
  };
};

type ProductSelections = {
  lineSelection?: Record<string, string>;
  /** manual = user pick / legacy saved; auto = algorithmic bind (refresh may replace). */
  selectionSource?: Record<string, LineSelectionSource>;
  /** Map of RFQ lineNumber → vendorId for sell-price override on convert. */
  lineVendorSelection?: Record<string, string>;
  selectedIds?: string[];
  extras?: Array<{
    lineNumber?: number;
    product: ProductMatch["product"];
  }>;
  addedLines?: Array<{
    lineNumber: number;
    description: string;
    quantity?: number;
    unit?: string;
  }>;
  clearedLineNumbers?: number[];
};

type RfqDetail = {
  id: string;
  channel: string;
  sourceRef: string;
  subject: string;
  rawText: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCompany: string;
  status: string;
  leadStage?: string;
  parsedCategory: string | null;
  parsedSpecs: Record<string, unknown> | null;
  parseConfidence: number | null;
  parseError: string | null;
  productSelections: ProductSelections | null;
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    direction: string;
    channel: string;
    body: string;
    createdAt: string;
  }>;
  quotes: Array<{
    id: string;
    quoteNumber: string;
    status: string;
    grandTotal: unknown;
    createdAt: string;
    updatedAt: string;
  }>;
};

type RfqRequirementItem = {
  lineNumber: number;
  description: string;
  quantity: number;
  unit: string;
  brand?: string | null;
  category?: string | null;
  model?: string | null;
  code?: string | null;
  extraNotes?: string | null;
  unitPrice?: number | null;
  taxRate?: number | null;
};

type RequirementMatch = {
  lineNumber: number;
  requirement: RfqRequirementItem;
  keywords: string[];
  matches: ProductMatch[];
};

type VendorQuotedLineItem = {
  lineNumber: number;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
};

type VendorLineQuote = {
  lineNumber: number;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  lineTotal: number | null;
  productKey: string;
};

type VendorContact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isPrimary: boolean;
};

type VendorMatch = {
  vendor: {
    id: string;
    name: string;
    phone: string;
    email: string;
    whatsappId: string;
    preferredChannel: "EMAIL" | "WHATSAPP";
    contacts?: VendorContact[];
  };
  category: string;
  subcategory: string;
  matchedKeywords: string[];
  score: number;
  productKey: string;
  lastPrice: number | null;
  lastQuotedAt: string | null;
  matchedLines?: VendorLineQuote[];
  estimatedTotal?: number | null;
  outreach: {
    id: string;
    status: string;
    threadRef: string;
    quotedPrice: number | null;
    quotedLineItems?: VendorQuotedLineItem[];
    quotedTotal?: number | null;
    requestedLineNumbers?: number[] | null;
    replyIntent?: string;
    negotiationNote?: string;
    previousQuotedPrice?: number | null;
    sentAt: string | null;
    repliedAt: string | null;
    negotiatedAt?: string | null;
    errorMessage: string;
  } | null;
};

type VendorDirectoryRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  whatsappId: string;
  preferredChannel: "EMAIL" | "WHATSAPP";
  contacts?: VendorContact[];
  categories?: Array<{ category: string; subcategory?: string }>;
  productHistory?: Array<{
    productKey?: string;
    lastPrice?: number | null;
    lastQuotedAt?: string | null;
  }>;
};

type PartyDirectoryRow = {
  id: string;
  legalName: string;
  tradeName?: string | null;
  email?: string | null;
  phone?: string | null;
  code?: string | null;
  type?: string | null;
  isVendor?: boolean;
  contacts?: Array<{
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    isPrimary?: boolean;
  }>;
};

type DirectoryHit = {
  kind: "vendor" | "client";
  key: string;
  name: string;
  subtitle: string;
  already: boolean;
  vendor?: VendorDirectoryRow;
  party?: PartyDirectoryRow;
  matchedVendor?: VendorDirectoryRow;
};

function phoneTail(value?: string | null) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function contactsOverlap(
  a: { email?: string | null; phone?: string | null },
  b: { email?: string | null; phone?: string | null }
) {
  const emailA = String(a.email || "")
    .trim()
    .toLowerCase();
  const emailB = String(b.email || "")
    .trim()
    .toLowerCase();
  if (emailA && emailB && emailA === emailB) return true;
  const phoneA = phoneTail(a.phone);
  const phoneB = phoneTail(b.phone);
  return Boolean(phoneA && phoneB && phoneA === phoneB);
}

function buildContactsForVendor(vendor: {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  whatsappId?: string;
  contacts?: VendorContact[];
}): VendorContact[] {
  const mapped =
    vendor.contacts && vendor.contacts.length > 0
      ? vendor.contacts.map((contact) => ({
          id: contact.id,
          name: contact.name || "",
          email: contact.email || "",
          phone: contact.phone || "",
          role: contact.role || "",
          isPrimary: Boolean(contact.isPrimary),
        }))
      : [];
  const vendorWa = (vendor.whatsappId || vendor.phone || "").trim();
  const hasPhone = mapped.some((contact) => Boolean(contact.phone?.trim()));
  if (vendorWa && !hasPhone) {
    mapped.push({
      id: `vendor-${vendor.id}-wa`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "WhatsApp",
      isPrimary: mapped.length === 0,
    });
  } else if (mapped.length === 0 && (vendor.email || vendorWa)) {
    mapped.push({
      id: `vendor-${vendor.id}`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "",
      isPrimary: true,
    });
  }
  return mapped;
}

/** Manual intake from the vendors directory when auto-match misses. */
function vendorDirectoryToMatch(
  vendor: VendorDirectoryRow,
  options?: {
    productKey?: string;
    lines?: Array<{
      lineNumber: number;
      description: string;
      quantity: number;
      unit: string;
    }>;
  }
): VendorMatch {
  const category = vendor.categories?.[0]?.category || "Manual";
  const subcategory = vendor.categories?.[0]?.subcategory || "";
  const productKey = options?.productKey || "manual";
  // Never invent a cost from an unrelated past quote when manually adding a
  // vendor to a first-time product. Prices appear after Recore / reply.
  const matchedLines = (options?.lines || []).map((line) => ({
    lineNumber: line.lineNumber,
    description: line.description,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: null,
    lineTotal: null,
    productKey,
  }));
  return {
    vendor: {
      id: vendor.id,
      name: vendor.name,
      phone: vendor.phone || "",
      email: vendor.email || "",
      whatsappId: vendor.whatsappId || "",
      preferredChannel: vendor.preferredChannel || "EMAIL",
      contacts: buildContactsForVendor(vendor),
    },
    category,
    subcategory,
    matchedKeywords: ["manual"],
    score: 0,
    productKey,
    lastPrice: null,
    lastQuotedAt: null,
    matchedLines,
    estimatedTotal: null,
    outreach: null,
  };
}

function vendorDisplayPrice(match: VendorMatch): {
  amount: number | null;
  source: string | null;
  lines: Array<{
    lineNumber: number;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number | null;
    lineTotal: number | null;
  }>;
} {
  const repliedLines = match.outreach?.quotedLineItems || [];
  if (repliedLines.length > 0) {
    const total =
      match.outreach?.quotedTotal ??
      repliedLines.reduce((sum, line) => sum + line.lineTotal, 0);
    const declined = match.outreach?.status === "DECLINED";
    return {
      amount: total,
      source: declined
        ? "Declined"
        : match.outreach?.status === "NEGOTIATING"
          ? "Negotiating"
          : match.outreach?.previousQuotedPrice != null &&
              match.outreach.previousQuotedPrice !== total
            ? "Updated quote"
            : "Vendor reply",
      lines: repliedLines,
    };
  }
  if (match.outreach?.quotedPrice != null) {
    const declined = match.outreach?.status === "DECLINED";
    return {
      amount: match.outreach.quotedPrice,
      source: declined
        ? "Declined"
        : match.outreach?.status === "NEGOTIATING"
          ? "Negotiating"
          : match.outreach?.previousQuotedPrice != null &&
              match.outreach.previousQuotedPrice !== match.outreach.quotedPrice
            ? "Updated quote"
            : "Vendor reply",
      lines: match.matchedLines || [],
    };
  }
  if (match.matchedLines && match.matchedLines.length > 0) {
    const withPrice = match.matchedLines.filter((l) => l.unitPrice != null);
    if (withPrice.length > 0) {
      return {
        amount:
          match.estimatedTotal ??
          withPrice.reduce((sum, l) => sum + (l.lineTotal || 0), 0),
        source: "Last quoted",
        lines: match.matchedLines,
      };
    }
  }
  if (match.lastPrice != null) {
    return {
      amount: match.lastPrice,
      source: "Last quoted",
      lines: match.matchedLines || [],
    };
  }
  return { amount: null, source: null, lines: match.matchedLines || [] };
}

type MarketplaceListing = {
  source: "amazon" | "flipkart" | "indiamart";
  title: string;
  price: number | null;
  currency: "INR";
  link: string;
  rating?: number;
  reviews?: number;
  thumbnail?: string;
  supplier?: string;
  moq?: string;
};

type MarketplaceComparison = {
  query: string;
  budget: number | null;
  catalogPrice: number | null;
  catalogProductName: string | null;
  amazon: MarketplaceListing[];
  flipkart: MarketplaceListing[];
  indiamart: MarketplaceListing[];
  fetchedAt: string;
  cached?: boolean;
  needsFetch?: boolean;
  errors?: string[];
  lines?: Array<{
    lineNumber: number;
    label: string;
    query: string;
    catalogPrice: number | null;
    catalogProductName: string | null;
    amazon: MarketplaceListing[];
    flipkart: MarketplaceListing[];
    indiamart: MarketplaceListing[];
  }>;
};

function PriceDelta({ value }: { value: number }) {
  const color =
    value > 0 ? "text-red-700" : value < 0 ? "text-dark-primary" : "text-mid-green";
  return (
    <span className={color}>
      {value > 0 ? "+" : ""}
      <Money value={value} />
    </span>
  );
}

/** Compact, price-first cell shared by marketplace + vendor columns for easy comparison. */
function ComparePriceCell({
  title,
  price,
  meta,
  href,
  marketplace,
  best,
}: {
  title: string;
  price: number | null;
  meta?: string;
  href?: string;
  marketplace: MarketplaceComparison;
  best?: boolean;
}) {
  return (
    <div
      className={`space-y-1.5 rounded-lg px-3 py-2.5 ${
        best ? "bg-mid-green/15 ring-1 ring-mid-green/40" : ""
      }`}
    >
      <div
        className={`rounded-md px-2.5 py-1.5 ${
          best ? "bg-mid-green/25" : "bg-dark-secondary/5"
        }`}
      >
        {price != null ? (
          <div className="text-base font-semibold tabular-nums text-dark-primary">
            <Money value={price} />
            {best ? (
              <span className="ml-1.5 align-middle text-[10px] font-medium uppercase tracking-wide text-mid-green">
                Best
              </span>
            ) : null}
          </div>
        ) : (
          <div className="text-sm font-medium text-mid-green">No price</div>
        )}
        {price != null && (marketplace.budget != null || marketplace.catalogPrice != null) ? (
          <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs leading-tight">
            {marketplace.budget != null ? (
              <span>
                bud <PriceDelta value={price - marketplace.budget} />
              </span>
            ) : null}
            {marketplace.catalogPrice != null ? (
              <span>
                cat <PriceDelta value={price - marketplace.catalogPrice} />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="line-clamp-1 text-sm font-medium text-dark-primary" title={title}>
        {title}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-mid-green">
        <span className="truncate">{meta || "—"}</span>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-medium hover:underline"
          >
            View
          </a>
        ) : null}
      </div>
    </div>
  );
}

function MarketplaceListingCell({
  listing,
  marketplace,
  best,
}: {
  listing: MarketplaceListing | undefined;
  marketplace: MarketplaceComparison;
  best?: boolean;
}) {
  if (!listing) {
    return <span className="block px-2 py-3 text-center text-xs text-mid-green">—</span>;
  }

  const metaParts = [
    listing.supplier,
    listing.rating != null
      ? `${listing.rating}★${listing.reviews != null ? ` (${listing.reviews.toLocaleString()})` : ""}`
      : null,
    listing.moq,
  ].filter(Boolean);

  return (
    <ComparePriceCell
      title={listing.title}
      price={listing.price}
      meta={metaParts.join(" · ")}
      href={listing.link}
      marketplace={marketplace}
      best={best}
    />
  );
}

function VendorListingCell({
  match,
  marketplace,
  best,
}: {
  match: VendorMatch | undefined;
  marketplace: MarketplaceComparison;
  best?: boolean;
}) {
  if (!match) {
    return <span className="block px-2 py-3 text-center text-xs text-mid-green">—</span>;
  }

  const display = vendorDisplayPrice(match);
  const meta = [match.vendor.name, display.source, `Score ${match.score}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <ComparePriceCell
      title={match.category + (match.subcategory ? ` / ${match.subcategory}` : "")}
      price={display.amount}
      meta={meta}
      marketplace={marketplace}
      best={best}
    />
  );
}

const MARKETPLACE_ROW_COUNT = 5;

function VendorPriceDetailModal({
  match,
  selectedByLine,
  onClose,
  onProductPriceSaved,
}: {
  match: VendorMatch;
  selectedByLine: Record<number, { id: string; name: string; offerPrice: number } | undefined>;
  onClose: () => void;
  onProductPriceSaved: (productId: string, price: number) => void;
}) {
  const display = vendorDisplayPrice(match);
  const lines =
    display.lines.length > 0
      ? display.lines
      : match.matchedLines || [];
  const sum =
    display.amount ??
    (lines.every((l) => l.lineTotal != null)
      ? lines.reduce((acc, l) => acc + (l.lineTotal || 0), 0)
      : null);
  const pricedCount = lines.filter((line) => line.unitPrice != null).length;
  const [mounted, setMounted] = useState(false);

  useDismissOnEscape(true, onClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const main = document.querySelector("main");
    const locked: Array<{ el: HTMLElement; overflow: string }> = [];
    for (const el of [document.documentElement, document.body, main]) {
      if (!(el instanceof HTMLElement)) continue;
      locked.push({ el, overflow: el.style.overflow });
      el.style.overflow = "hidden";
    }
    return () => {
      for (const entry of locked) {
        entry.el.style.overflow = entry.overflow;
      }
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overscroll-none bg-dark-primary/50 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vendor-price-title"
      {...dialogBackdropDismissProps(onClose)}
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
    >
      <div
        className="flex max-h-[min(92vh,820px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-light-green/30 bg-white shadow-[0_24px_80px_rgba(11,43,38,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-light-green/25 bg-[linear-gradient(180deg,rgba(232,242,236,0.55),rgba(255,255,255,0.95))] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-mid-green/10 px-2.5 py-1 text-[11px] font-medium text-mid-green">
              Vendor costs
              {display.source ? ` · ${display.source}` : ""}
            </div>
            <h3
              id="vendor-price-title"
              className="mt-2 text-lg font-semibold tracking-tight text-dark-primary"
            >
              {match.vendor.name}
            </h3>
            <p className="mt-1 text-sm text-mid-green">
              {lines.length > 0
                ? `${pricedCount}/${lines.length} line${lines.length === 1 ? "" : "s"} priced`
                : "Per-product quote from this vendor"}
              {match.category ? ` · ${match.category}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-3">
            <div className="rounded-xl border border-light-green/30 bg-white px-3 py-2 text-right shadow-sm">
              <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                Total cost
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums text-dark-primary">
                {sum != null ? <Money value={sum} /> : "—"}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-mid-green transition hover:bg-dark-secondary/8 hover:text-dark-primary"
              aria-label="Close" title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {lines.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-light-green/40 bg-light-green/10 px-4 py-10 text-center">
              <p className="text-sm font-medium text-dark-primary">
                No per-product prices yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-mid-green">
                Send a Recore — when the vendor replies with line prices, they show
                up here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {lines.map((line) => {
                const selected = selectedByLine[line.lineNumber];
                const priced = line.unitPrice != null;
                return (
                  <li
                    key={line.lineNumber}
                    className={`rounded-2xl border px-4 py-3 transition ${
                      priced
                        ? "border-light-green/35 bg-[#f7faf8]/70"
                        : "border-dashed border-light-green/40 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[10px] font-medium tabular-nums text-mid-green">
                            Line {line.lineNumber}
                          </span>
                          <span className="text-[11px] tabular-nums text-mid-green">
                            qty {line.quantity} {line.unit}
                          </span>
                          {!priced ? (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                              Awaiting price
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 text-sm font-medium leading-snug text-dark-primary">
                          {line.description}
                        </p>
                        {selected ? (
                          <p className="mt-1 truncate text-[11px] text-mid-green">
                            Catalog · {selected.name}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-mid-green/80">
                            No catalog product selected for this line
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                          Line total
                        </div>
                        <div className="mt-0.5 text-sm font-semibold tabular-nums text-dark-primary">
                          {line.lineTotal != null ? (
                            <Money value={line.lineTotal} />
                          ) : (
                            "—"
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2 border-t border-light-green/20 pt-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-white/90 px-3 py-2">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                          Vendor unit
                        </div>
                        <div className="mt-0.5 text-sm tabular-nums text-dark-primary">
                          {line.unitPrice != null ? (
                            <Money value={line.unitPrice} />
                          ) : (
                            <span className="text-mid-green">—</span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/90 px-3 py-2">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                          Your last / sell
                        </div>
                        <div className="mt-1">
                          {selected ? (
                            <ProductLastPriceInput
                              productId={selected.id}
                              value={selected.offerPrice || line.unitPrice || 0}
                              onSaved={(price) =>
                                onProductPriceSaved(selected.id, price)
                              }
                            />
                          ) : (
                            <span className="text-xs text-mid-green">
                              Pick a product on the RFQ first
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-light-green/25 bg-white px-5 py-3.5 sm:px-6">
          <p className="text-xs text-mid-green">
            {lines.length > 0
              ? `${lines.length} product line${lines.length === 1 ? "" : "s"} from this vendor`
              : "Costs appear after a priced vendor reply"}
          </p>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                Sum
              </div>
              <div className="text-sm font-semibold tabular-nums text-dark-primary">
                {sum != null ? <Money value={sum} /> : "—"}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-mid-green px-4 py-2 text-sm font-medium text-background shadow-[0_8px_20px_rgba(45,106,79,0.2)] transition hover:bg-dark-secondary"
            >
              Done
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
}

type NegotiateSendPayload =
  | { mode: "ai"; plainNote: string }
  | { mode: "manual"; subject: string; body: string; plainNote?: string };

function buildManualNegotiationDraft(match: VendorMatch) {
  const company = "QuoteFlow";
  const threadRef = match.outreach?.threadRef || "";
  const baseSubject =
    match.outreach?.threadRef
      ? match.outreach.quotedPrice != null ||
        (match.outreach.quotedLineItems && match.outreach.quotedLineItems.length > 0)
        ? `Re: Quote negotiation [REF:${threadRef}]`
        : `Re: Quote request [REF:${threadRef}]`
      : "Re: Quote negotiation";
  const display = vendorDisplayPrice(match);
  const priceLine =
    display.amount != null
      ? `Your current quote totals about Rs.${Number(display.amount).toLocaleString("en-IN")}.\n\n`
      : "";
  const body = `Hello ${match.vendor.name},

Thank you for your quotation. We would like to negotiate as follows:

${priceLine}[Write your ask here]

Please reply with your best revised unit prices (INR) for each line, or let us know if you cannot revise.

Reference: [REF:${threadRef || "—"}]

Thanks,
${company}`;
  return { subject: baseSubject, body };
}

function VendorNegotiateModal({
  match,
  busy,
  onClose,
  onSend,
}: {
  match: VendorMatch;
  busy: boolean;
  onClose: () => void;
  onSend: (payload: NegotiateSendPayload) => Promise<void>;
}) {
  const display = vendorDisplayPrice(match);
  const manualSeed = useMemo(() => buildManualNegotiationDraft(match), [match]);
  const [mode, setMode] = useState<"ai" | "manual">("ai");
  const [note, setNote] = useState("");
  const [subject, setSubject] = useState(manualSeed.subject);
  const [body, setBody] = useState(manualSeed.body);
  const [localError, setLocalError] = useState("");
  const [mounted, setMounted] = useState(false);

  useDismissOnEscape(true, onClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const main = document.querySelector("main");
    const scrollTop = main instanceof HTMLElement ? main.scrollTop : 0;
    const locked: Array<{ el: HTMLElement; overflow: string }> = [];
    for (const el of [document.documentElement, document.body, main]) {
      if (!(el instanceof HTMLElement)) continue;
      locked.push({ el, overflow: el.style.overflow });
      el.style.overflow = "hidden";
    }
    if (main instanceof HTMLElement) main.scrollTop = scrollTop;
    return () => {
      for (const entry of locked) entry.el.style.overflow = entry.overflow;
      if (main instanceof HTMLElement) main.scrollTop = scrollTop;
    };
  }, []);

  async function submit() {
    setLocalError("");
    try {
      if (mode === "ai") {
        if (note.trim().length < 3) {
          setLocalError("Write a short note in your own words.");
          return;
        }
        await onSend({ mode: "ai", plainNote: note.trim() });
        return;
      }
      if (!subject.trim()) {
        setLocalError("Add an email subject.");
        return;
      }
      if (body.trim().length < 10) {
        setLocalError("Write the full email body before sending.");
        return;
      }
      await onSend({
        mode: "manual",
        subject: subject.trim(),
        body: body.trim(),
        plainNote: note.trim() || undefined,
      });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Could not send");
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overscroll-none bg-dark-primary/50 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="negotiate-title"
      {...dialogBackdropDismissProps(onClose)}
    >
      <div
        className="flex max-h-[min(92vh,860px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-light-green/30 bg-white shadow-[0_24px_80px_rgba(11,43,38,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-light-green/25 px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-mid-green/10 px-2.5 py-1 text-[11px] font-medium text-mid-green">
              <Mail className="h-3 w-3" strokeWidth={1.75} />
              Same Recore thread
            </div>
            <h3
              id="negotiate-title"
              className="mt-2 text-lg font-semibold tracking-tight text-dark-primary"
            >
              Negotiate · {match.vendor.name}
            </h3>
            <p className="mt-1 text-sm text-mid-green">
              {display.amount != null ? (
                <>
                  Current quote sum <Money value={display.amount} /> ·{" "}
                </>
              ) : null}
              Choose AI polish or write the email yourself.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-mid-green transition hover:bg-dark-secondary/8 hover:text-dark-primary"
            aria-label="Close" title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="shrink-0 px-5 pt-4">
          <div className="inline-flex rounded-full bg-dark-secondary/[0.05] p-1">
            <button
              type="button"
              onClick={() => setMode("ai")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
                mode === "ai"
                  ? "bg-mid-green text-background shadow-sm"
                  : "text-mid-green hover:bg-light-green/20"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              Write with AI
            </button>
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
                mode === "manual"
                  ? "bg-mid-green text-background shadow-sm"
                  : "text-mid-green hover:bg-light-green/20"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" strokeWidth={1.75} />
              Write manually
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {mode === "ai" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-light-green/25 bg-light-green/10 px-3 py-2.5 text-xs text-mid-green">
                Type a casual note. AI will turn it into a polite business email and send
                it on the same thread.
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-mid-green">
                  Your note
                </span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={8}
                  placeholder="e.g. price too high, ask 10% less on monitors and UPS, need best rate this week"
                  className="w-full resize-none rounded-xl border border-light-green/35 bg-white px-3 py-3 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-light-green/25 bg-light-green/10 px-3 py-2.5 text-xs text-mid-green">
                Edit the subject and full email. Thread reference is kept automatically.
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-mid-green">
                  Subject
                </span>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-10 w-full rounded-xl border border-light-green/35 bg-white px-3 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-mid-green">
                  Message
                </span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={12}
                  className="w-full resize-none rounded-xl border border-light-green/35 bg-white px-3 py-3 font-mono text-[12px] leading-relaxed text-dark-primary outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                />
              </label>
            </div>
          )}
          {localError ? (
            <p className="mt-3 text-xs text-red-700">{localError}</p>
          ) : null}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-light-green/25 px-5 py-3.5">
          <p className="text-xs text-mid-green">
            {mode === "ai"
              ? "AI formats your note, then sends"
              : "Sends your email exactly as written"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-mid-green transition hover:bg-dark-secondary/5 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-mid-green px-4 py-2 text-sm font-medium text-background shadow-[0_8px_20px_rgba(45,106,79,0.25)] transition hover:bg-dark-secondary disabled:opacity-60"
            >
              {mode === "ai" ? (
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {busy
                ? "Sending…"
                : mode === "ai"
                  ? "Format & send"
                  : "Send email"}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
}

function VendorRecoreLinePickerModal({
  match,
  rfqId,
  items,
  busy,
  onClose,
  onSend,
}: {
  match: VendorMatch;
  rfqId: string;
  items: RfqRequirementItem[];
  busy: boolean;
  onClose: () => void;
  onSend: (input: {
    channel: RecoreChannel;
    lineNumbers: number[];
    contactIds: string[];
    subject: string;
    body: string;
  }) => Promise<void>;
}) {
  const matchedSet = useMemo(
    () => new Set((match.matchedLines || []).map((line) => line.lineNumber)),
    [match.matchedLines]
  );
  const savedDraft = useMemo(
    () => loadRecoreDraft(rfqId, match.vendor.id),
    [rfqId, match.vendor.id]
  );
  const defaultChecked = useMemo(
    () =>
      items.length === 0
        ? []
        : items
            .filter(
              (item) => matchedSet.size === 0 || matchedSet.has(item.lineNumber)
            )
            .map((item) => item.lineNumber),
    [items, matchedSet]
  );

  function contactReachable(contact: VendorContact, channel: RecoreChannel) {
    return channel === "WHATSAPP"
      ? Boolean(contact.phone?.trim())
      : Boolean(contact.email?.trim());
  }

  function normalizeContacts(
    list: VendorContact[],
    vendorId: string
  ): VendorContact[] {
    const seen = new Set<string>();
    const out: VendorContact[] = [];
    list.forEach((contact, index) => {
      const fallback = `vendor-${vendorId}-c${index}-${contact.email || contact.phone || contact.name || "x"}`;
      const id = String(contact.id || "").trim() || fallback;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({
        id,
        name: contact.name || "",
        email: contact.email || "",
        phone: contact.phone || "",
        role: contact.role || "",
        isPrimary: Boolean(contact.isPrimary),
      });
    });
    return out;
  }

  function buildVendorContacts(vendor: VendorMatch["vendor"]): VendorContact[] {
    let list =
      vendor.contacts && vendor.contacts.length > 0 ? [...vendor.contacts] : [];
    const vendorWa = (vendor.whatsappId || vendor.phone || "").trim();
    const hasWa = list.some((contact) => Boolean(contact.phone?.trim()));
    if (vendorWa && !hasWa) {
      list = [
        ...list,
        {
          id: `vendor-${vendor.id}-wa`,
          name: vendor.name,
          email: vendor.email || "",
          phone: vendorWa,
          role: "WhatsApp",
          isPrimary: list.length === 0,
        },
      ];
    } else if (list.length === 0 && (vendor.email || vendorWa)) {
      list = [
        {
          id: `vendor-${vendor.id}`,
          name: vendor.name,
          email: vendor.email || "",
          phone: vendorWa,
          role: "",
          isPrimary: true,
        },
      ];
    }
    return normalizeContacts(list, vendor.id);
  }

  function pickDefaultChannel(
    list: VendorContact[],
    vendor: VendorMatch["vendor"],
    draftChannel?: RecoreChannel
  ): RecoreChannel {
    const hasEmail = list.some((contact) => Boolean(contact.email?.trim()));
    const hasPhone = list.some((contact) => Boolean(contact.phone?.trim()));
    if (draftChannel === "WHATSAPP" && hasPhone) return "WHATSAPP";
    if (draftChannel === "EMAIL" && hasEmail) return "EMAIL";
    if (vendor.preferredChannel === "WHATSAPP" && hasPhone) return "WHATSAPP";
    if (vendor.preferredChannel === "EMAIL" && hasEmail) return "EMAIL";
    // Phone-only vendors (e.g. NetWire without email) must open on WhatsApp.
    if (hasPhone && !hasEmail) return "WHATSAPP";
    if (hasEmail) return "EMAIL";
    if (hasPhone) return "WHATSAPP";
    return "EMAIL";
  }

  const { contacts: fallbackContacts, aliasIdToKeptId } = useMemo(() => {
    return dedupeRecoreContacts(buildVendorContacts(match.vendor));
  }, [match.vendor]);
  const defaultChannel: RecoreChannel = pickDefaultChannel(
    fallbackContacts,
    match.vendor,
    savedDraft?.channel
  );

  function seedContactIds(
    list: VendorContact[],
    channel: RecoreChannel,
    preferredIds?: string[]
  ): Set<string> {
    if (preferredIds && preferredIds.length > 0) {
      const kept = preferredIds.filter((id) => {
        const contact = list.find((row) => row.id === id);
        return contact ? contactReachable(contact, channel) : false;
      });
      if (kept.length > 0) return new Set(kept);
    }
    if (channel === "WHATSAPP") {
      const primary = list.find(
        (contact) => contact.isPrimary && contact.phone?.trim()
      );
      const first = list.find((contact) => contact.phone?.trim());
      const seed = primary || first;
      return new Set(seed ? [seed.id] : []);
    }
    const primary = list.find(
      (contact) => contact.isPrimary && contact.email?.trim()
    );
    const first = list.find((contact) => contact.email?.trim());
    const seed = primary || first;
    return new Set(seed ? [seed.id] : []);
  }

  const validItemLines = items.map((item) => item.lineNumber);
  const restoredLines = filterDraftLineNumbers(savedDraft, validItemLines);
  const staleDraft =
    Boolean(savedDraft) &&
    savedDraft!.lineNumbers.length > 0 &&
    restoredLines.length === 0 &&
    validItemLines.length > 0;
  const initialLines =
    !staleDraft && restoredLines.length > 0
      ? restoredLines
      : defaultChecked.length > 0
        ? defaultChecked
        : validItemLines;

  const [channel, setChannel] = useState<RecoreChannel>(defaultChannel);
  const [checked, setChecked] = useState<Set<number>>(
    () => new Set(initialLines)
  );
  const [contacts, setContacts] = useState<VendorContact[]>(fallbackContacts);
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(
    () =>
      seedContactIds(
        fallbackContacts,
        defaultChannel,
        savedDraft?.contactIds
          ? resolveRecoreContactIds(
              savedDraft.contactIds,
              aliasIdToKeptId
            )
          : undefined
      )
  );
  const draftStillValid = Boolean(savedDraft) && !staleDraft;
  const hasRestoredEmail = Boolean(
    draftStillValid &&
      savedDraft?.draftTouched &&
      (savedDraft.subject || savedDraft.body)
  );
  const [subject, setSubject] = useState(
    hasRestoredEmail ? savedDraft?.subject || "" : ""
  );
  const [body, setBody] = useState(hasRestoredEmail ? savedDraft?.body || "" : "");
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftTick, setDraftTick] = useState(0);
  const [localError, setLocalError] = useState("");
  const [addRecipientOpen, setAddRecipientOpen] = useState(false);
  const [addingRecipient, setAddingRecipient] = useState(false);
  const [newRecipient, setNewRecipient] = useState({
    name: "",
    email: "",
    phone: "",
    role: "",
    isPrimary: false,
  });
  const draftTouchedRef = useRef(hasRestoredEmail);
  const contactsLoadedRef = useRef(fallbackContacts.length > 0);
  const lastDraftKeyRef = useRef(hasRestoredEmail ? "restored" : "");
  const skipPreviewOnceRef = useRef(hasRestoredEmail);
  const channelRef = useRef(channel);
  const checkedRef = useRef(checked);
  const selectedContactIdsRef = useRef(selectedContactIds);
  const subjectRef = useRef(subject);
  const bodyRef = useRef(body);
  channelRef.current = channel;
  checkedRef.current = checked;
  selectedContactIdsRef.current = selectedContactIds;
  subjectRef.current = subject;
  bodyRef.current = body;

  useEffect(() => {
    if (!staleDraft) return;
    clearRecoreDraft(rfqId, match.vendor.id);
  }, [staleDraft, rfqId, match.vendor.id]);

  const lineKey = useMemo(
    () => [...checked].sort((a, b) => a - b).join(","),
    [checked]
  );

  function toggle(lineNumber: number) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) next.delete(lineNumber);
      else next.add(lineNumber);
      return next;
    });
  }

  function toggleContact(contactId: string) {
    setSelectedContactIds((prev) => {
      const next = new Set(prev);
      if (next.has(contactId)) next.delete(contactId);
      else next.add(contactId);
      return next;
    });
  }

  function markDraftEdited() {
    draftTouchedRef.current = true;
  }

  function persistDraft() {
    saveRecoreDraft(rfqId, match.vendor.id, {
      channel: channelRef.current,
      lineNumbers: [...checkedRef.current].sort((a, b) => a - b),
      contactIds: [...selectedContactIdsRef.current],
      subject: subjectRef.current,
      body: bodyRef.current,
      draftTouched: draftTouchedRef.current,
    });
  }

  function switchChannel(next: RecoreChannel) {
    if (next === channel) return;
    setChannel(next);
    setSelectedContactIds((prev) => {
      const kept = [...prev].filter((id) => {
        const contact = contacts.find((row) => row.id === id);
        if (!contact) return false;
        return next === "WHATSAPP" ? Boolean(contact.phone) : Boolean(contact.email);
      });
      if (kept.length > 0) return new Set(kept);
      return seedContactIds(contacts, next);
    });
    setLocalError("");
  }

  function resetNewRecipientForm() {
    setNewRecipient({
      name: "",
      email: "",
      phone: "",
      role: "",
      isPrimary: false,
    });
  }

  async function saveNewRecipient() {
    setLocalError("");
    const name = newRecipient.name.trim();
    const email = newRecipient.email.trim();
    const phone = newRecipient.phone.trim();
    const role = newRecipient.role.trim();
    if (!name && !email && !phone) {
      setLocalError("Enter a name, email, or phone for the recipient.");
      return;
    }
    if (channel === "EMAIL" && !email) {
      setLocalError("Add an email address to send Recore by email.");
      return;
    }
    if (channel === "WHATSAPP" && !phone) {
      setLocalError("Add a WhatsApp / phone number to send Recore by WhatsApp.");
      return;
    }
    setAddingRecipient(true);
    try {
      const res = await fetch(`/api/vendors/${match.vendor.id}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          role,
          isPrimary: newRecipient.isPrimary,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data.error === "string"
            ? data.error
            : data.error?.formErrors?.[0] ||
              "Could not save recipient on this vendor.";
        setLocalError(message);
        return;
      }
      const created: VendorContact = {
        id: String(data.id),
        name: String(data.name || name),
        email: String(data.email || email),
        phone: String(data.phone || phone),
        role: String(data.role || role),
        isPrimary: Boolean(data.isPrimary),
      };
      setContacts((prev) => {
        const withoutSynthetic = prev.filter(
          (contact) => !String(contact.id).startsWith(`vendor-${match.vendor.id}`)
        );
        const next = created.isPrimary
          ? withoutSynthetic.map((contact) => ({ ...contact, isPrimary: false }))
          : withoutSynthetic;
        return normalizeContacts([...next, created], match.vendor.id);
      });
      setSelectedContactIds((prev) => new Set([...prev, created.id]));
      resetNewRecipientForm();
      setAddRecipientOpen(false);
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : "Could not save recipient"
      );
    } finally {
      setAddingRecipient(false);
    }
  }

  function handleClose() {
    persistDraft();
    onClose();
  }

  function reloadDraft() {
    draftTouchedRef.current = false;
    lastDraftKeyRef.current = "";
    skipPreviewOnceRef.current = false;
    setDraftTick((tick) => tick + 1);
  }

  // Autosave while editing + flush on tab hide / unload.
  useEffect(() => {
    const timer = window.setTimeout(persistDraft, 400);
    return () => window.clearTimeout(timer);
  }, [channel, checked, selectedContactIds, subject, body, rfqId, match.vendor.id]);

  useEffect(() => {
    const flush = () => persistDraft();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      persistDraft();
    };
  }, [rfqId, match.vendor.id]);

  useEffect(() => {
    // Restored drafts already have subject/body — skip the first preview when
    // contacts are already available from the vendor match payload.
    if (skipPreviewOnceRef.current && contactsLoadedRef.current) {
      skipPreviewOnceRef.current = false;
      lastDraftKeyRef.current = `${lineKey}::${draftTick}`;
      return;
    }
    skipPreviewOnceRef.current = false;

    const draftKey = `${lineKey}::${draftTick}`;
    let cancelled = false;
    const controller = new AbortController();
    const lineNumbers = lineKey
      ? lineKey
          .split(",")
          .map((value) => Number(value))
          .filter((n) => n > 0)
      : [];

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      if (lastDraftKeyRef.current === draftKey) return;
      setDraftBusy(true);
      try {
        const res = await fetch(
          `/api/rfqs/${rfqId}/vendors/${match.vendor.id}/recore`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              preview: true,
              productKey: match.productKey,
              ...(lineNumbers.length > 0 ? { lineNumbers } : {}),
            }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setLocalError(
            typeof data.error === "string"
              ? data.error
              : "Could not load email draft"
          );
          return;
        }
        lastDraftKeyRef.current = draftKey;
        setLocalError("");
        if (Array.isArray(data.contacts) && data.contacts.length > 0) {
          contactsLoadedRef.current = true;
          const normalized = normalizeContacts(
            data.contacts as VendorContact[],
            match.vendor.id
          );
          const { contacts: nextContacts, aliasIdToKeptId: previewAliases } =
            dedupeRecoreContacts(normalized);
          setContacts(nextContacts);
          const nextChannel = pickDefaultChannel(
            nextContacts,
            {
              ...match.vendor,
              preferredChannel:
                data.preferredChannel === "WHATSAPP" ? "WHATSAPP" : match.vendor.preferredChannel,
              whatsappId:
                typeof data.whatsappId === "string"
                  ? data.whatsappId
                  : match.vendor.whatsappId,
              phone:
                typeof data.phone === "string" ? data.phone : match.vendor.phone,
            },
            channelRef.current
          );
          if (nextChannel !== channelRef.current) {
            setChannel(nextChannel);
          }
          setSelectedContactIds((prev) =>
            seedContactIds(
              nextContacts,
              nextChannel,
              resolveRecoreContactIds([...prev], previewAliases)
            )
          );
        }
        if (!draftTouchedRef.current) {
          setSubject(typeof data.subject === "string" ? data.subject : "");
          setBody(typeof data.body === "string" ? data.body : "");
        }
      } catch (error) {
        if (
          cancelled ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        setLocalError("Could not load email draft");
      } finally {
        if (!cancelled) setDraftBusy(false);
      }
    }, draftTick > 0 ? 0 : 450);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [lineKey, draftTick, match.productKey, match.vendor.id, rfqId]);

  async function submit() {
    setLocalError("");
    const lineNumbers = [...checked].sort((a, b) => a - b);
    if (items.length > 0 && lineNumbers.length === 0) {
      setLocalError("Select at least one line to request from this vendor.");
      return;
    }
    const contactIds = [...selectedContactIds];
    if (contactIds.length === 0) {
      setLocalError(
        channel === "WHATSAPP"
          ? "Select at least one WhatsApp contact."
          : "Select at least one POC to email."
      );
      return;
    }
    if (!body.trim()) {
      setLocalError("Write the message body before sending.");
      return;
    }
    if (channel === "EMAIL" && !subject.trim()) {
      setLocalError("Write the email subject and body before sending.");
      return;
    }
    try {
      await onSend({
        channel,
        lineNumbers,
        contactIds,
        subject: subject.trim(),
        body: body.trim(),
      });
      clearRecoreDraft(rfqId, match.vendor.id);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Could not send");
    }
  }

  const selectedRecipients = contacts.filter((contact) =>
    selectedContactIds.has(contact.id)
  );
  const reachableContacts = contacts.filter((contact) =>
    channel === "WHATSAPP" ? Boolean(contact.phone) : Boolean(contact.email)
  );
  const allLinesSelected = items.length > 0 && checked.size === items.length;
  const [mounted, setMounted] = useState(false);

  useDismissOnEscape(true, handleClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep the RFQ page from scrolling/jumping while the overlay is open.
  // Modals are portaled to body because the RFQ layout uses a CSS transform
  // (which traps position:fixed inside the scroll container).
  useEffect(() => {
    const main = document.querySelector("main");
    const scrollTop = main instanceof HTMLElement ? main.scrollTop : 0;
    const locked: Array<{ el: HTMLElement; overflow: string }> = [];
    for (const el of [document.documentElement, document.body, main]) {
      if (!(el instanceof HTMLElement)) continue;
      locked.push({ el, overflow: el.style.overflow });
      el.style.overflow = "hidden";
    }
    if (main instanceof HTMLElement) main.scrollTop = scrollTop;

    return () => {
      for (const entry of locked) {
        entry.el.style.overflow = entry.overflow;
      }
      if (main instanceof HTMLElement) main.scrollTop = scrollTop;
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overscroll-none bg-dark-primary/50 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recore-lines-title"
      {...dialogBackdropDismissProps(handleClose)}
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
    >
      <div
        className="flex max-h-[min(92vh,920px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-light-green/30 bg-white shadow-[0_24px_80px_rgba(11,43,38,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-light-green/25 bg-[linear-gradient(180deg,rgba(232,242,236,0.55),rgba(255,255,255,0.95))] px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-mid-green/10 px-2.5 py-1 text-[11px] font-medium text-mid-green">
              {channel === "WHATSAPP" ? (
                <MessageCircle className="h-3 w-3" strokeWidth={1.75} />
              ) : (
                <Mail className="h-3 w-3" strokeWidth={1.75} />
              )}
              Vendor request
            </div>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="recore-lines-title"
                  className="text-lg font-semibold tracking-tight text-dark-primary"
                >
                  Recore · {match.vendor.name}
                </h3>
                <p className="mt-1 text-sm text-mid-green">
                  Choose channel, recipients, and lines — then refine the draft.
                </p>
              </div>
              <div className="inline-flex shrink-0 rounded-xl border border-light-green/35 bg-white p-1">
                <button
                  type="button"
                  onClick={() => switchChannel("EMAIL")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    channel === "EMAIL"
                      ? "bg-mid-green text-background shadow-sm"
                      : "text-mid-green hover:bg-light-green/30"
                  }`}
                >
                  <Mail className="h-3 w-3" strokeWidth={1.75} />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => switchChannel("WHATSAPP")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    channel === "WHATSAPP"
                      ? "bg-mid-green text-background shadow-sm"
                      : "text-mid-green hover:bg-light-green/30"
                  }`}
                >
                  <MessageCircle className="h-3 w-3" strokeWidth={1.75} />
                  WhatsApp
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-2 text-mid-green transition hover:bg-dark-secondary/8 hover:text-dark-primary"
            aria-label="Close" title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,17.5rem)_minmax(0,1fr)_minmax(0,1.35fr)]">
          <section className="flex min-h-0 flex-col border-b border-light-green/20 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-2 border-b border-light-green/15 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-medium text-dark-primary">
                <Users className="h-3.5 w-3.5 text-mid-green" strokeWidth={1.75} />
                Recipients
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-dark-secondary/5 px-2 py-0.5 text-[11px] tabular-nums text-mid-green">
                  {selectedRecipients.length}/{reachableContacts.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAddRecipientOpen((open) => !open);
                    setLocalError("");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-light-green/35 bg-white px-2 py-1 text-[11px] font-medium text-mid-green transition hover:bg-light-green/20"
                >
                  <Plus className="h-3 w-3" strokeWidth={1.75} />
                  Add
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {addRecipientOpen ? (
                <div className="mb-3 space-y-2 rounded-xl border border-mid-green/25 bg-mid-green/[0.04] p-3">
                  <div className="text-[11px] font-medium text-dark-primary">
                    New recipient · saved on {match.vendor.name}
                  </div>
                  <input
                    value={newRecipient.name}
                    onChange={(event) =>
                      setNewRecipient((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Name"
                    className="h-9 w-full rounded-lg border border-light-green/35 bg-white px-2.5 text-sm outline-none focus:border-mid-green"
                  />
                  <input
                    value={newRecipient.role}
                    onChange={(event) =>
                      setNewRecipient((current) => ({
                        ...current,
                        role: event.target.value,
                      }))
                    }
                    placeholder="Role (optional)"
                    className="h-9 w-full rounded-lg border border-light-green/35 bg-white px-2.5 text-sm outline-none focus:border-mid-green"
                  />
                  <input
                    type="email"
                    value={newRecipient.email}
                    onChange={(event) =>
                      setNewRecipient((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    placeholder="Email"
                    className="h-9 w-full rounded-lg border border-light-green/35 bg-white px-2.5 text-sm outline-none focus:border-mid-green"
                  />
                  <input
                    value={newRecipient.phone}
                    onChange={(event) =>
                      setNewRecipient((current) => ({
                        ...current,
                        phone: event.target.value,
                      }))
                    }
                    placeholder="WhatsApp / phone (+91…)"
                    className="h-9 w-full rounded-lg border border-light-green/35 bg-white px-2.5 text-sm outline-none focus:border-mid-green"
                  />
                  <label className="flex items-center gap-2 text-[11px] text-mid-green">
                    <input
                      type="checkbox"
                      checked={newRecipient.isPrimary}
                      onChange={(event) =>
                        setNewRecipient((current) => ({
                          ...current,
                          isPrimary: event.target.checked,
                        }))
                      }
                    />
                    Set as primary POC
                  </label>
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={addingRecipient}
                      onClick={() => {
                        resetNewRecipientForm();
                        setAddRecipientOpen(false);
                      }}
                      className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-mid-green hover:bg-white/80 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={addingRecipient}
                      onClick={() => void saveNewRecipient()}
                      className="inline-flex items-center gap-1 rounded-lg bg-mid-green px-2.5 py-1.5 text-[11px] font-medium text-background disabled:opacity-60"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.75} />
                      {addingRecipient ? "Saving…" : "Save recipient"}
                    </button>
                  </div>
                </div>
              ) : null}
              {contacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-light-green/40 bg-light-green/10 px-3 py-6 text-center text-xs leading-relaxed text-mid-green">
                  No POCs yet. Use <span className="font-medium">Add</span> to save a
                  recipient on this vendor
                  {channel === "WHATSAPP"
                    ? " (include a WhatsApp number)."
                    : " (include an email)."}
                </div>
              ) : reachableContacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-light-green/40 bg-light-green/10 px-3 py-6 text-center text-xs leading-relaxed text-mid-green">
                  {channel === "WHATSAPP"
                    ? "No WhatsApp numbers on file. Add a recipient with a phone number."
                    : "No emails on file. Add a recipient with an email address."}
                </div>
              ) : (
                <ul className="space-y-2">
                  {contacts.map((contact, index) => {
                    const reachable =
                      channel === "WHATSAPP"
                        ? Boolean(contact.phone)
                        : Boolean(contact.email);
                    const selected = selectedContactIds.has(contact.id);
                    return (
                      <li key={contact.id || `recore-contact-${index}`}>
                        <label
                          className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-2.5 transition ${
                            selected
                              ? "border-mid-green/40 bg-mid-green/10 shadow-[inset_0_0_0_1px_rgba(45,106,79,0.08)]"
                              : "border-light-green/25 bg-white hover:border-mid-green/25 hover:bg-light-green/10"
                          } ${!reachable ? "cursor-not-allowed opacity-55" : ""}`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selected}
                            disabled={!reachable}
                            onChange={() => toggleContact(contact.id)}
                          />
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-medium text-dark-primary">
                                {contact.name || "Contact"}
                              </span>
                              {contact.isPrimary ? (
                                <span className="rounded-full bg-dark-secondary/8 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-mid-green">
                                  Primary
                                </span>
                              ) : null}
                            </span>
                            {contact.role ? (
                              <span className="mt-0.5 block text-[11px] text-mid-green">
                                {contact.role}
                              </span>
                            ) : null}
                            <span className="mt-1 block truncate text-xs text-dark-primary/80">
                              {channel === "WHATSAPP"
                                ? contact.phone || "No WhatsApp number"
                                : contact.email || "No email"}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col border-b border-light-green/20 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-2 border-b border-light-green/15 px-4 py-3">
              <div className="text-sm font-medium text-dark-primary">Lines</div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-dark-secondary/5 px-2 py-0.5 text-[11px] tabular-nums text-mid-green">
                  {checked.size}/{items.length || 0}
                </span>
                {items.length > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setChecked(
                        allLinesSelected
                          ? new Set()
                          : new Set(items.map((item) => item.lineNumber))
                      )
                    }
                    className="text-[11px] font-medium text-mid-green underline-offset-2 hover:underline"
                  >
                    {allLinesSelected ? "Clear" : "Select all"}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-light-green/40 bg-light-green/10 px-3 py-6 text-center text-xs leading-relaxed text-mid-green">
                  No structured lines — the full RFQ text will go in the message.
                </div>
              ) : (
                <ul className="space-y-2">
                  {items.map((item, index) => {
                    const matched = matchedSet.has(item.lineNumber);
                    const selected = checked.has(item.lineNumber);
                    return (
                      <li key={`recore-line-${item.lineNumber}-${index}`}>
                        <label
                          className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-2.5 transition ${
                            selected
                              ? "border-mid-green/40 bg-mid-green/10"
                              : "border-light-green/25 bg-white hover:border-mid-green/25 hover:bg-light-green/10"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selected}
                            onChange={() => toggle(item.lineNumber)}
                          />
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-mid-green">
                              <span className="font-medium">Line {item.lineNumber}</span>
                              <span>·</span>
                              <span>
                                qty {item.quantity} {item.unit}
                              </span>
                              {matched ? (
                                <span className="rounded-full bg-mid-green/15 px-1.5 py-0.5 text-[10px] font-medium text-dark-primary">
                                  matched
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1 block text-sm leading-snug text-dark-primary">
                              {item.description}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col bg-[#f7faf8]/70">
            <div className="flex items-center justify-between gap-2 border-b border-light-green/15 px-4 py-3">
              <div className="text-sm font-medium text-dark-primary">
                {channel === "WHATSAPP" ? "WhatsApp draft" : "Email draft"}
              </div>
              <button
                type="button"
                disabled={draftBusy}
                onClick={reloadDraft}
                className="inline-flex items-center gap-1.5 rounded-lg border border-light-green/35 bg-white px-2.5 py-1 text-[11px] font-medium text-mid-green transition hover:bg-light-green/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${draftBusy ? "animate-spin" : ""}`}
                  strokeWidth={1.75}
                />
                {draftBusy ? "Updating…" : "Reload draft"}
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <div className="rounded-xl border border-light-green/30 bg-white px-3 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                  To
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedRecipients.length > 0 ? (
                    selectedRecipients.map((contact, index) => (
                      <span
                        key={contact.id || `recore-to-${index}`}
                        className="inline-flex max-w-full items-center gap-1 rounded-full bg-mid-green/10 px-2.5 py-1 text-[11px] text-dark-primary"
                      >
                        <span className="truncate font-medium">
                          {contact.name ||
                            (channel === "WHATSAPP" ? contact.phone : contact.email)}
                        </span>
                        {channel === "WHATSAPP" ? (
                          contact.phone ? (
                            <span className="truncate text-mid-green">
                              {contact.phone}
                            </span>
                          ) : null
                        ) : contact.email ? (
                          <span className="truncate text-mid-green">{contact.email}</span>
                        ) : null}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-mid-green">No recipients selected</span>
                  )}
                </div>
              </div>
              {channel === "EMAIL" ? (
                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-mid-green">
                    Subject
                  </span>
                  <input
                    value={subject}
                    onChange={(event) => {
                      markDraftEdited();
                      setSubject(event.target.value);
                    }}
                    className="h-10 w-full rounded-xl border border-light-green/35 bg-white px-3 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                  />
                </label>
              ) : (
                <div className="rounded-xl border border-light-green/25 bg-white/80 px-3 py-2 text-[11px] leading-relaxed text-mid-green">
                  Subject is folded into the WhatsApp message as a bold first line.
                  {subject.trim() ? (
                    <span className="mt-1 block truncate text-dark-primary/80">
                      *{subject.trim()}*
                    </span>
                  ) : null}
                </div>
              )}
              <label className="flex min-h-[18rem] flex-1 flex-col">
                <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-mid-green">
                  Message
                </span>
                <textarea
                  value={body}
                  onChange={(event) => {
                    markDraftEdited();
                    setBody(event.target.value);
                  }}
                  className="min-h-[18rem] flex-1 resize-none rounded-xl border border-light-green/35 bg-white px-3 py-3 font-mono text-[12px] leading-relaxed text-dark-primary outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                />
              </label>
            </div>
          </section>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-light-green/25 bg-white px-5 py-3.5 sm:px-6">
          <div className="min-w-0 text-xs text-mid-green">
            {localError ? (
              <span className="text-red-700">{localError}</span>
            ) : (
              <span>
                {channel === "WHATSAPP" ? "WhatsApp" : "Email"} to{" "}
                {selectedRecipients.length} contact
                {selectedRecipients.length === 1 ? "" : "s"}
                {items.length > 0
                  ? ` · ${checked.size} line${checked.size === 1 ? "" : "s"}`
                  : ""}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-mid-green transition hover:bg-dark-secondary/5 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || draftBusy}
              className="inline-flex items-center gap-2 rounded-xl bg-mid-green px-4 py-2 text-sm font-medium text-background shadow-[0_8px_20px_rgba(45,106,79,0.25)] transition hover:bg-dark-secondary disabled:opacity-60"
            >
              {channel === "WHATSAPP" ? (
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {busy
                ? "Sending…"
                : channel === "WHATSAPP"
                  ? "Send WhatsApp"
                  : "Send Recore"}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
}

type VendorThreadMessage = {
  id: string;
  direction: string;
  createdAt: string;
  body: string;
  type: string;
};

function VendorThreadModal({
  vendorName,
  threadRef,
  status,
  messages,
  loading,
  onClose,
}: {
  vendorName: string;
  threadRef: string;
  status: string;
  messages: VendorThreadMessage[];
  loading: boolean;
  onClose: () => void;
}) {
  useDismissOnEscape(true, onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vendor-thread-title"
      {...dialogBackdropDismissProps(onClose)}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-dark-secondary/10 px-5 py-4">
          <div>
            <h3
              id="vendor-thread-title"
              className="text-base font-semibold text-dark-primary"
            >
              {vendorName} · email thread
            </h3>
            <p className="mt-0.5 text-xs text-mid-green">
              {threadRef ? `REF ${threadRef}` : "Negotiation / Recore thread"}
              {status ? ` · ${status}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-mid-green hover:bg-dark-secondary/10"
            aria-label="Close" title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="text-sm text-mid-green">Loading thread…</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-mid-green">No emails in this thread yet.</p>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`rounded-lg border px-3 py-2.5 text-sm ${
                  message.direction === "OUT"
                    ? "border-mid-green/30 bg-mid-green/10"
                    : "border-dark-secondary/10 bg-dark-secondary/5"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-wide text-mid-green">
                  <span>
                    {message.direction === "OUT" ? "Sent" : "Received"}
                    {message.type ? ` · ${message.type.replace(/_/g, " ")}` : ""}
                  </span>
                  <span>
                    {format(new Date(message.createdAt), "dd MMM yyyy HH:mm")}
                  </span>
                </div>
                <EmailBodyText
                  className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-dark-primary"
                  body={
                    message.body.length > 4000
                      ? `${message.body.slice(0, 4000)}…`
                      : message.body
                  }
                />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function rowPrices(
  amazon: MarketplaceListing | undefined,
  flipkart: MarketplaceListing | undefined,
  indiamart: MarketplaceListing | undefined,
  vendor: VendorMatch | undefined
): { amazon: number | null; flipkart: number | null; indiamart: number | null; vendor: number | null; best: number | null } {
  const vendorPrice = vendor == null ? null : vendorDisplayPrice(vendor).amount;
  const prices = {
    amazon: amazon?.price ?? null,
    flipkart: flipkart?.price ?? null,
    indiamart: indiamart?.price ?? null,
    vendor: vendorPrice,
  };
  const numbered = Object.values(prices).filter((p): p is number => p != null);
  return { ...prices, best: numbered.length ? Math.min(...numbered) : null };
}

function MarketplaceComparisonGrid({
  marketplace,
  vendorMatches,
  query,
}: {
  marketplace: MarketplaceComparison;
  vendorMatches: VendorMatch[];
  query?: string;
}) {
  const searchQuery = (query || marketplace.query || "").split(" | ")[0] || marketplace.query;
  const amazon = relevantListings(marketplace.amazon ?? [], searchQuery);
  const flipkart = relevantListings(marketplace.flipkart ?? [], searchQuery);
  const indiamart = relevantListings(marketplace.indiamart ?? [], searchQuery);
  const comparableVendors = vendorMatches.filter((match) =>
    listingRelevantToQuery(
      `${match.vendor.name} ${match.category} ${match.subcategory || ""}`,
      searchQuery
    )
  );
  const catalog = displayCatalogComparator({
    query: searchQuery,
    catalogPrice: marketplace.catalogPrice,
    catalogProductName: marketplace.catalogProductName,
  });
  const globalBest = lowestPositivePrice([
    ...amazon.map((listing) => listing.price),
    ...flipkart.map((listing) => listing.price),
    ...indiamart.map((listing) => listing.price),
    ...comparableVendors.map((match) => vendorDisplayPrice(match).amount),
  ]);
  const comparableVendorIds = new Set(comparableVendors.map((match) => match.vendor.id));
  const pricedMarketplace: MarketplaceComparison = {
    ...marketplace,
    catalogPrice: catalog.price,
    catalogProductName: catalog.name,
  };
  const rows = Array.from({ length: MARKETPLACE_ROW_COUNT }, (_, index) => index);
  const hasAny =
    amazon.length > 0 || flipkart.length > 0 || indiamart.length > 0 || vendorMatches.length > 0;

  return (
    <div className="space-y-2">
      {(catalog.price != null || marketplace.budget != null) && (
        <div className="flex flex-wrap gap-3 text-xs">
          {catalog.price != null ? (
            <span className="rounded-md bg-dark-secondary/5 px-2 py-1">
              Catalog:{" "}
              <span className="font-semibold tabular-nums text-dark-primary">
                <Money value={catalog.price} />
              </span>
              {catalog.name ? (
                <span className="text-mid-green"> · {catalog.name}</span>
              ) : null}
            </span>
          ) : null}
          {marketplace.budget != null ? (
            <span className="rounded-md bg-dark-secondary/5 px-2 py-1">
              Budget:{" "}
              <span className="font-semibold tabular-nums text-dark-primary">
                <Money value={marketplace.budget} />
              </span>
            </span>
          ) : null}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-dark-secondary/5 text-xs uppercase tracking-wide text-mid-green">
            <tr>
              <th className="w-10 px-2 py-2 font-medium">#</th>
              <th className="px-2 py-2 font-medium">Amazon</th>
              <th className="px-2 py-2 font-medium">Flipkart</th>
              <th className="px-2 py-2 font-medium">IndiaMART</th>
              <th className="px-2 py-2 font-medium">Vendors</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((index) => {
              const prices = rowPrices(
                amazon[index],
                flipkart[index],
                indiamart[index],
                vendorMatches[index]
              );
              const vendorIsComparable = vendorMatches[index]
                ? comparableVendorIds.has(vendorMatches[index].vendor.id)
                : false;

              return (
                <tr
                  key={index}
                  className={index % 2 === 1 ? "bg-light-green/10" : undefined}
                >
                  <td className="px-2 py-1.5 align-top text-xs font-medium text-mid-green">
                    {index + 1}
                  </td>
                  <td className="px-1 py-1 align-top">
                    <MarketplaceListingCell
                      listing={amazon[index]}
                      marketplace={pricedMarketplace}
                      best={globalBest != null && prices.amazon === globalBest}
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <MarketplaceListingCell
                      listing={flipkart[index]}
                      marketplace={pricedMarketplace}
                      best={globalBest != null && prices.flipkart === globalBest}
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <MarketplaceListingCell
                      listing={indiamart[index]}
                      marketplace={pricedMarketplace}
                      best={globalBest != null && prices.indiamart === globalBest}
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <VendorListingCell
                      match={vendorMatches[index]}
                      marketplace={pricedMarketplace}
                      best={
                        vendorIsComparable &&
                        globalBest != null &&
                        prices.vendor === globalBest
                      }
                    />
                  </td>
                </tr>
              );
            })}

            {!hasAny ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-mid-green">
                  No marketplace or vendor listings found for this query.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function RfqDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [rfq, setRfq] = useState<RfqDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [parseBannerDismissed, setParseBannerDismissed] = useState(false);
  const [matches, setMatches] = useState<ProductMatch[]>([]);
  const [itemMatches, setItemMatches] = useState<RequirementMatch[]>([]);
  const [requirements, setRequirements] = useState<RfqRequirementItem[]>([]);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [selectionsSettled, setSelectionsSettled] = useState(false);
  const [lineSelection, setLineSelection] = useState<Record<number, string>>({});
  const [selectionSource, setSelectionSource] = useState<Record<number, LineSelectionSource>>({});
  const [lineVendorSelection, setLineVendorSelection] = useState<
    Record<number, string>
  >({});
  const [extraMatchesByLine, setExtraMatchesByLine] = useState<Record<number, ProductMatch[]>>({});
  const [workspaceInventoryEnabled, setWorkspaceInventoryEnabled] =
    useState(true);
  const workspaceProductIds = useMemo(
    () =>
      collectRfqWorkspaceProductIds({
        matches,
        itemMatches,
        extraMatchesByLine,
        lineSelection,
        productSelections: rfq?.productSelections ?? null,
      }),
    [
      matches,
      itemMatches,
      extraMatchesByLine,
      lineSelection,
      rfq?.productSelections,
    ]
  );
  // Defer stock map until core RFQ is on screen so balances don't contend
  // with the RFQ / matches / vendors boot path.
  const { inventoryMap, inventoryLoading } = useInventoryMap(
    workspaceInventoryEnabled &&
      !loading &&
      !!rfq &&
      selectionsSettled &&
      workspaceProductIds.length > 0,
    workspaceProductIds
  );
  const inventoryMapRef = useRef(inventoryMap);
  inventoryMapRef.current = inventoryMap;
  const [vendorMatches, setVendorMatches] = useState<VendorMatch[]>([]);
  const [vendorProductKey, setVendorProductKey] = useState("");
  const [draftSyncPreview, setDraftSyncPreview] = useState<{
    unmatchedExisting?: number;
    staleRfqBindings?: number;
    changes: Array<{
      kind: string;
      rfqLineId?: number;
      aliasName?: string;
      fields?: string[];
    }>;
    lineCount: number;
  } | null>(null);
  const [draftSyncUpToDate, setDraftSyncUpToDate] = useState(false);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [vendorError, setVendorError] = useState("");
  const loadSeqRef = useRef(0);
  const rfqBootAbortRef = useRef<AbortController | null>(null);
  const vendorLoadSeqRef = useRef(0);
  const [addVendorOpen, setAddVendorOpen] = useState(false);
  const [vendorSearch, setVendorSearch] = useState("");
  const [directoryHits, setDirectoryHits] = useState<DirectoryHit[]>([]);
  const [vendorSearchBusy, setVendorSearchBusy] = useState(false);
  const [addingDirectoryHit, setAddingDirectoryHit] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [pendingClient, setPendingClient] = useState<{
    hit: DirectoryHit;
    phone: string;
    email: string;
  } | null>(null);
  const manualVendorIdsRef = useRef<Set<string>>(new Set());
  const vendorMatchesRef = useRef(vendorMatches);
  vendorMatchesRef.current = vendorMatches;
  const addedVendorIdsKey = vendorMatches
    .map((match) => match.vendor.id)
    .join("|");
  const [recoreBusy, setRecoreBusy] = useState("");
  const [recoreVendor, setRecoreVendor] = useState<VendorMatch | null>(null);
  const [checkRepliesBusy, setCheckRepliesBusy] = useState(false);
  const [checkRepliesMsg, setCheckRepliesMsg] = useState("");
  const [priceDetailVendor, setPriceDetailVendor] = useState<VendorMatch | null>(
    null
  );
  const [negotiateVendor, setNegotiateVendor] = useState<VendorMatch | null>(null);
  const [negotiateBusy, setNegotiateBusy] = useState(false);
  const [threadVendor, setThreadVendor] = useState<VendorMatch | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadData, setThreadData] = useState<{
    vendorName: string;
    threadRef: string;
    status: string;
    messages: VendorThreadMessage[];
  } | null>(null);
  const [marketplace, setMarketplace] = useState<MarketplaceComparison | null>(null);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);
  const [marketplaceError, setMarketplaceError] = useState("");
  const [marketplaceFetched, setMarketplaceFetched] = useState(false);
  const [customerDetailsOpen, setCustomerDetailsOpen] = useState(false);
  const [aiParseDetailsOpen, setAiParseDetailsOpen] = useState(false);
  const [threadOpen, setThreadOpen] = useState(false);
  const [linkedQuotesOpen, setLinkedQuotesOpen] = useState(false);
  const [rawMessageOpen, setRawMessageOpen] = useState(false);
  const [requestedProductsOpen, setRequestedProductsOpen] = useState(false);
  const [summaryPanelOpen, setSummaryPanelOpen] = useState(false);
  const [expandedSearchLine, setExpandedSearchLine] = useState<number | null>(null);
  const [focusedVendorLineNumber, setFocusedVendorLineNumber] = useState<number | null>(
    null
  );
  const [vendorListScope, setVendorListScope] = useState<"line" | "all">("line");
  const [catalogDraft, setCatalogDraft] = useState<{
    lineNumber?: number;
    requirement: CatalogRequirementInput;
    mode?: "no_match" | "alternative";
  } | null>(null);
  const [addedLines, setAddedLines] = useState<RfqRequirementItem[]>([]);
  const [acceptUndo, setAcceptUndo] = useState<Record<number, string> | null>(null);
  const [acceptNotice, setAcceptNotice] = useState("");
  const [acceptReview, setAcceptReview] = useState<StrongMatchPreviewRow[] | null>(
    null
  );
  const [catalogReplaceConfirm, setCatalogReplaceConfirm] = useState<{
    lineNumber: number;
    product: PickableProduct;
    existingLabel: string;
  } | null>(null);
  const [missingItemText, setMissingItemText] = useState("");
  const [missingItemQty, setMissingItemQty] = useState("1");
  const [missingItemUnit, setMissingItemUnit] = useState("pcs");
  const [missingItemError, setMissingItemError] = useState("");

  const rfqSimpleOverlayOpen =
    customerDetailsOpen ||
    aiParseDetailsOpen ||
    threadOpen ||
    linkedQuotesOpen ||
    rawMessageOpen ||
    requestedProductsOpen;

  const dismissRfqSimpleOverlays = useCallback(() => {
    setCustomerDetailsOpen(false);
    setAiParseDetailsOpen(false);
    setThreadOpen(false);
    setLinkedQuotesOpen(false);
    setRawMessageOpen(false);
    setRequestedProductsOpen(false);
  }, []);

  useDismissOnEscape(rfqSimpleOverlayOpen, dismissRfqSimpleOverlays);

  const selectionsHydrated = useRef(false);
  const skipNextSave = useRef(true);
  const selectionDirtyRef = useRef(false);
  const selectionSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectionPersistSnapshotRef = useRef({
    lineSelection: {} as Record<number, string>,
    selectionSource: {} as Record<number, LineSelectionSource>,
    lineVendorSelection: {} as Record<number, string>,
    selected: new Set<string>(),
    extraMatchesByLine: {} as Record<number, ProductMatch[]>,
    matches: [] as ProductMatch[],
    addedLines: [] as RfqRequirementItem[],
    clearedLineNumbers: new Set<number>(),
  });
  const addedLinesRef = useRef<RfqRequirementItem[]>([]);
  const touchedLinesRef = useRef<Set<number>>(new Set());
  const confirmedLinesRef = useRef<Set<number>>(new Set());
  const clearedLineNumbersRef = useRef<Set<number>>(new Set());
  const selectionSourceRef = useRef(selectionSource);
  const lineSelectionRef = useRef(lineSelection);
  const itemMatchesRef = useRef(itemMatches);
  const extrasRef = useRef(extraMatchesByLine);
  useEffect(() => {
    lineSelectionRef.current = lineSelection;
    selectionSourceRef.current = selectionSource;
    itemMatchesRef.current = itemMatches;
    extrasRef.current = extraMatchesByLine;
    addedLinesRef.current = addedLines;
    const legacyContexts = buildLegacyLineSelectionContexts({
      lineSelection,
      items: itemMatches.map((item) => ({
        lineNumber: item.lineNumber,
        requirementText: requirementMatchText(item.requirement),
        matches: [...(extraMatchesByLine[item.lineNumber] || []), ...item.matches],
      })),
      extraIdsByLine: Object.fromEntries(
        Object.entries(extraMatchesByLine).map(([key, rows]) => [
          Number(key),
          rows.map((row) => row.product.id),
        ])
      ),
    });
    confirmedLinesRef.current = confirmedLineNumbers(
      Object.fromEntries(
        Object.entries(lineSelection).map(([line, pid]) => [String(line), pid])
      ),
      Object.fromEntries(
        Object.entries(selectionSource).map(([line, src]) => [String(line), src])
      ),
      legacyContexts
    );
    selectionPersistSnapshotRef.current = {
      lineSelection,
      selectionSource,
      lineVendorSelection,
      selected,
      extraMatchesByLine,
      matches,
      addedLines,
      clearedLineNumbers: clearedLineNumbersRef.current,
    };
  }, [
    lineSelection,
    selectionSource,
    lineVendorSelection,
    selected,
    extraMatchesByLine,
    matches,
    addedLines,
    itemMatches,
  ]);

  const saveProductSelectionsNow = useCallback(
    async (opts?: { keepalive?: boolean; silent?: boolean }) => {
      if (!id || !selectionsHydrated.current) {
        return { ok: false as const, error: "Selections not ready" };
      }
      const snap = selectionPersistSnapshotRef.current;
      const payload = buildRfqProductSelectionsPayload({
        lineSelection: snap.lineSelection,
        selectionSource: snap.selectionSource,
        lineVendorSelection: snap.lineVendorSelection,
        selectedIds: snap.selected,
        extraMatchesByLine: snap.extraMatchesByLine,
        matches: snap.matches,
        addedLines: snap.addedLines,
        clearedLineNumbers: snap.clearedLineNumbers,
      });
      const result = await patchRfqProductSelections(id, payload, opts);
      if (result.ok) {
        selectionDirtyRef.current = false;
        if (!opts?.keepalive) {
          setRfq((prev) =>
            prev
              ? {
                  ...prev,
                  productSelections:
                    (result.productSelections as RfqDetail["productSelections"]) ??
                    prev.productSelections,
                }
              : prev
          );
        }
      } else {
        selectionDirtyRef.current = true;
        if (!opts?.silent && !opts?.keepalive) {
          toast(result.error, "error");
        }
      }
      return result;
    },
    [id, toast]
  );

  const flushProductSelections = useCallback(
    (opts?: { keepalive?: boolean }) => {
      if (!id || !selectionsHydrated.current || !selectionDirtyRef.current) {
        return;
      }
      if (selectionSaveTimeoutRef.current) {
        clearTimeout(selectionSaveTimeoutRef.current);
        selectionSaveTimeoutRef.current = null;
      }
      void saveProductSelectionsNow({ ...opts, silent: opts?.keepalive });
    },
    [id, saveProductSelectionsNow]
  );

  const catalogStockLookup = useCallback(
    (productId: string) => inventoryMapRef.current[productId],
    []
  );

  const applySavedSelections = useCallback((
    saved: ProductSelections | null | undefined,
    list: ProductMatch[],
    perItem: RequirementMatch[]
  ) => {
    const hasSaved =
      Boolean(saved) &&
      ((saved!.selectedIds?.length ?? 0) > 0 ||
        Object.keys(saved!.lineSelection || {}).length > 0 ||
        Object.keys(saved!.lineVendorSelection || {}).length > 0 ||
        (saved!.extras?.length ?? 0) > 0 ||
        (saved!.addedLines?.length ?? 0) > 0 ||
        (saved!.clearedLineNumbers?.length ?? 0) > 0);
    if (!hasSaved) {
      const autoLines = restoreVisibleLineSelection({
        saved: null,
        items: perItem.map((item) => ({
          lineNumber: item.lineNumber,
          requirementText: requirementMatchText(item.requirement),
          matches: item.matches,
        })),
        extraIdsByLine: {},
        autoWhenEmpty: true,
        stockLookup: catalogStockLookup,
      });
      const auto = new Set<string>(Object.values(autoLines));
      const autoSource: Record<number, LineSelectionSource> = {};
      for (const line of Object.keys(autoLines).map(Number)) {
        autoSource[line] = "auto";
      }
      setSelected(auto);
      setLineSelection(autoLines);
      setSelectionSource(autoSource);
      setLineVendorSelection({});
      setExtraMatchesByLine({});
      return;
    }

    const mergedSource = mergeSelectionSourceWithSaved(
      saved!.lineSelection,
      saved!.selectionSource
    );

    const vendorSel: Record<number, string> = {};
    for (const [k, v] of Object.entries(saved!.lineVendorSelection || {})) {
      const n = Number(k);
      if (Number.isFinite(n) && v) vendorSel[n] = v;
    }

    const suggestedIdsByLine: Record<number, Set<string>> = {};
    for (const item of perItem) {
      suggestedIdsByLine[item.lineNumber] = new Set(
        item.matches.map((match) => match.product.id)
      );
    }

    const extrasByLine: Record<number, ProductMatch[]> = {};
    const pickedMatches: ProductMatch[] = [];
    for (const extra of filterPersistedLineExtras({
      extras: saved!.extras || [],
      lineSelection: saved!.lineSelection,
      suggestedIdsByLine,
    })) {
      const match: ProductMatch = {
        score: 0,
        matchedTokens: ["saved"],
        product: {
          id: extra.product.id,
          code: extra.product.code,
          name: extra.product.name,
          description: extra.product.description || "",
          unit: extra.product.unit || "pcs",
          offerPrice: extra.product.offerPrice,
          lastPrice: extra.product.lastPrice ?? extra.product.offerPrice,
          taxRate: extra.product.taxRate ?? 18,
        },
      };
      if (extra.lineNumber != null) {
        const arr = extrasByLine[extra.lineNumber] ?? [];
        if (!arr.some((m) => m.product.id === match.product.id)) {
          arr.push(match);
          extrasByLine[extra.lineNumber] = arr;
        }
      } else {
        pickedMatches.push(match);
      }
    }

    if (pickedMatches.length > 0) {
      setMatches((prev) => {
        const seen = new Set(prev.map((m) => m.product.id));
        const merged = [...prev];
        for (const m of pickedMatches) {
          if (!seen.has(m.product.id)) {
            seen.add(m.product.id);
            merged.push(m);
          }
        }
        return merged;
      });
    }

    clearedLineNumbersRef.current = new Set(
      (saved!.clearedLineNumbers ?? []).filter((n) => Number.isFinite(n) && n > 0)
    );
    const savedMap: Record<number, string> = {};
    for (const [k, v] of Object.entries(saved!.lineSelection || {})) {
      const n = Number(k);
      if (Number.isFinite(n) && v) savedMap[n] = v;
    }
    const extraIdsByLine: Record<number, string[]> = {};
    for (const [line, rows] of Object.entries(extrasByLine)) {
      extraIdsByLine[Number(line)] = rows.map((row) => row.product.id);
    }
    const workspaceItems = perItem.map((item) => ({
      lineNumber: item.lineNumber,
      requirementText: requirementMatchText(item.requirement),
      matches: [...(extrasByLine[item.lineNumber] || []), ...item.matches],
    }));
    const legacyContexts = buildLegacyLineSelectionContexts({
      lineSelection: savedMap,
      items: workspaceItems,
      extraIdsByLine,
    });
    const confirmed = confirmedLineNumbers(
      saved!.lineSelection,
      mergedSource,
      legacyContexts
    );
    const lineSel = restoreVisibleLineSelection({
      saved: savedMap,
      items: workspaceItems,
      extraIdsByLine,
      autoWhenEmpty: true,
      confirmedLines: confirmed,
      clearedLines: clearedLineNumbersRef.current,
      stockLookup: catalogStockLookup,
    });
    const nextSource: Record<number, LineSelectionSource> = {};
    for (const [key, src] of Object.entries(mergedSource)) {
      const line = Number(key);
      if (Number.isFinite(line) && lineSel[line]) nextSource[line] = src;
    }
    for (const line of confirmed) {
      if (lineSel[line] && nextSource[line] == null) {
        nextSource[line] = "manual";
      }
    }
    for (const [lineStr, pid] of Object.entries(lineSel)) {
      const line = Number(lineStr);
      if (pid && nextSource[line] == null) nextSource[line] = "auto";
    }

    setExtraMatchesByLine(extrasByLine);
    setLineSelection(lineSel);
    setSelectionSource(nextSource);
    setLineVendorSelection(vendorSel);
    setSelected(
      new Set(
        perItem.length > 0
          ? Object.values(lineSel)
          : saved!.selectedIds?.length
            ? saved!.selectedIds
            : Object.values(lineSel)
      )
    );
  }, [catalogStockLookup]);

  useEffect(() => {
    if (
      inventoryLoading ||
      !selectionsHydrated.current ||
      !selectionsSettled ||
      itemMatches.length === 0
    ) {
      return;
    }
    const extraIdsByLine = Object.fromEntries(
      Object.entries(extraMatchesByLine).map(([key, rows]) => [
        Number(key),
        rows.map((row) => row.product.id),
      ])
    );
    const items = itemMatches.map((item) => ({
      lineNumber: item.lineNumber,
      requirementText: requirementMatchText(item.requirement),
      matches: [...(extraMatchesByLine[item.lineNumber] || []), ...item.matches],
    }));
    const next = restoreVisibleLineSelection({
      saved: lineSelectionRef.current,
      items,
      extraIdsByLine,
      autoWhenEmpty: true,
      confirmedLines: confirmedLinesRef.current,
      clearedLines: clearedLineNumbersRef.current,
      stockLookup: catalogStockLookup,
    });
    const same =
      Object.keys(next).length === Object.keys(lineSelectionRef.current).length &&
      Object.entries(next).every(
        ([line, pid]) => lineSelectionRef.current[Number(line)] === pid
      );
    if (same) return;
    skipNextSave.current = true;
    selectionDirtyRef.current = false;
    const nextSource = { ...selectionSourceRef.current };
    for (const lineStr of Object.keys(next)) {
      const line = Number(lineStr);
      if (Number.isFinite(line) && nextSource[line] == null) nextSource[line] = "auto";
    }
    setLineSelection(next);
    setSelectionSource(nextSource);
    setSelected(new Set(Object.values(next)));
  }, [
    inventoryLoading,
    inventoryMap,
    itemMatches,
    extraMatchesByLine,
    catalogStockLookup,
    selectionsSettled,
  ]);

  const loadMatches = useCallback(async (saved?: ProductSelections | null) => {
    setMatchesLoading(true);
    selectionsHydrated.current = false;
    setSelectionsSettled(false);
    skipNextSave.current = true;
    try {
      await queryClient.invalidateQueries({ queryKey: rfqKeys.matches(id, false) });
      const data = await queryClient.fetchQuery({
        queryKey: rfqKeys.matches(id, false),
        queryFn: ({ signal }) => fetchRfqMatches(id, { refresh: true, signal }),
        staleTime: 60_000,
      });
      if (!data.ok) {
        setError(
          typeof data.error === "string" ? data.error : "Could not match catalog products"
        );
        return;
      }
      setKeywords(data.keywords || []);
      const list = (data.matches || []) as ProductMatch[];
      const perItem = (data.itemMatches || []) as RequirementMatch[];
      const reqs = (data.requirements || []) as RfqRequirementItem[];
      const added = saved?.addedLines
        ? asAddedLinesFromSelections(saved.addedLines)
        : addedLinesRef.current;
      addedLinesRef.current = added;
      setAddedLines(added);
      const merged = mergeAddedRequirementLines(perItem, reqs, added);
      setMatches(list);
      setItemMatches(merged.items);
      setRequirements(merged.requirements);
      selectionDirtyRef.current = true;
      applySavedSelections(saved ?? null, list, merged.items);
      setExpandedSearchLine(null);
      selectionsHydrated.current = true;
      setSelectionsSettled(true);
    } catch (err) {
      setError(userFacingFetchError(err, "Could not match catalog products"));
      if (!selectionsHydrated.current) {
        const added = saved?.addedLines
          ? asAddedLinesFromSelections(saved.addedLines)
          : addedLinesRef.current;
        addedLinesRef.current = added;
        setAddedLines(added);
        const merged = mergeAddedRequirementLines([], [], added);
        setMatches([]);
        setItemMatches(merged.items);
        setRequirements(merged.requirements);
        skipNextSave.current = true;
        selectionDirtyRef.current = false;
        applySavedSelections(saved ?? null, [], merged.items);
        selectionsHydrated.current = true;
        setSelectionsSettled(true);
      }
    } finally {
      setMatchesLoading(false);
    }
  }, [id, applySavedSelections, queryClient]);

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    const soft = Boolean(opts?.soft);
    const seq = ++loadSeqRef.current;
    if (!soft) setLoading(true);
    try {
      const res = await fetch(`/api/rfqs/${id}`);
      if (seq !== loadSeqRef.current) return;
      if (!res.ok) {
        const data = await parseApiJson<{ error?: string }>(
          res,
          res.status === 404 ? "RFQ not found" : "Could not refresh RFQ"
        ).catch(() => ({ error: undefined as string | undefined }));
        if (seq !== loadSeqRef.current) return;
        if (res.status === 404) {
          setRfq(null);
          setError(
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "RFQ not found"
          );
        } else if (!soft) {
          setError(
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Could not load RFQ"
          );
        }
        // Soft refresh failures keep the current RFQ on screen.
        return;
      }
      const data = await parseApiJson<RfqDetail>(res, "Could not load RFQ");
      if (seq !== loadSeqRef.current) return;
      setRfq(data);
      if (!soft) setError("");
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      if (!soft) {
        setError(userFacingFetchError(err, "Could not load RFQ"));
      }
    } finally {
      if (seq === loadSeqRef.current && !soft) setLoading(false);
    }
  }, [id]);

  const loadVendorMatches = useCallback(async (opts?: { soft?: boolean }) => {
    const soft = Boolean(opts?.soft);
    const seq = ++vendorLoadSeqRef.current;
    if (!soft) setVendorsLoading(true);
    setVendorError("");
  const vendorCacheToken = rfq
    ? rfqVendorMatchClientCacheToken(rfq.updatedAt, rfq.parsedCategory)
    : "";
  if (vendorCacheToken) {
    const cached = readRfqVendorMatchClientCache(id, vendorCacheToken);
    if (cached?.matches) {
      const incoming = cached.matches as VendorMatch[];
      setVendorProductKey(cached.productKey || "");
      setVendorMatches((prev) => {
        const ids = new Set(incoming.map((match) => match.vendor.id));
        const keptManual = prev.filter(
          (match) =>
            manualVendorIdsRef.current.has(match.vendor.id) &&
            !ids.has(match.vendor.id)
        );
        return [...incoming, ...keptManual];
      });
      if (!soft) setVendorsLoading(false);
    }
  }
    try {
      const response = await fetch(`/api/rfqs/${id}/vendors`);
      const data = await parseApiJson<{
        matches?: VendorMatch[];
        productKey?: string;
        error?: string;
      }>(response, "Could not match vendors");
      if (seq !== vendorLoadSeqRef.current) return;
      if (response.ok) {
        const incoming = data.matches || [];
        setVendorProductKey(data.productKey || "");
        setVendorMatches((prev) => {
          const ids = new Set(incoming.map((match) => match.vendor.id));
          const keptManual = prev.filter(
            (match) =>
              manualVendorIdsRef.current.has(match.vendor.id) &&
              !ids.has(match.vendor.id)
          );
          return [...incoming, ...keptManual];
        });
        if (vendorCacheToken) {
          writeRfqVendorMatchClientCache(id, vendorCacheToken, {
            matches: incoming,
            productKey: data.productKey || "",
          });
        }
        setVendorError("");
      } else {
        setVendorError(
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Could not match vendors"
        );
      }
    } catch (err) {
      if (seq !== vendorLoadSeqRef.current) return;
      setVendorError(userFacingFetchError(err, "Could not match vendors"));
    } finally {
      if (seq === vendorLoadSeqRef.current && !soft) {
        setVendorsLoading(false);
      }
    }
  }, [id, rfq?.updatedAt, rfq?.parsedCategory]);

  useEffect(() => {
    if (!addVendorOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setVendorSearchBusy(true);
      try {
        const q = vendorSearch.trim();
        const vendorParams = new URLSearchParams({
          active: "true",
          list: "1",
          limit: "25",
        });
        const partyParams = new URLSearchParams({
          active: "true",
          take: "25",
        });
        if (q) {
          vendorParams.set("q", q);
          partyParams.set("q", q);
        }
        const [vendorRes, partyRes] = await Promise.all([
          fetch(`/api/vendors?${vendorParams}`),
          fetch(`/api/parties?${partyParams}`),
        ]);
        const vendorData = await vendorRes.json().catch(() => []);
        const partyData = await partyRes.json().catch(() => []);
        if (cancelled) return;

        const vendors = (
          Array.isArray(vendorData) ? vendorData : []
        ) as VendorDirectoryRow[];
        const partiesRaw = Array.isArray(partyData)
          ? partyData
          : Array.isArray(partyData?.items)
            ? partyData.items
            : [];
        const parties = partiesRaw as PartyDirectoryRow[];

        const addedIds = new Set(
          addedVendorIdsKey ? addedVendorIdsKey.split("|") : []
        );
        const hits: DirectoryHit[] = vendors.slice(0, 25).map((vendor) => ({
          kind: "vendor" as const,
          key: `vendor:${vendor.id}`,
          name: vendor.name,
          subtitle: [
            vendor.categories?.[0]?.category,
            vendor.email || vendor.whatsappId || vendor.phone || "No contact",
          ]
            .filter(Boolean)
            .join(" · "),
          already: addedIds.has(vendor.id),
          vendor,
        }));

        for (const party of parties.slice(0, 25)) {
          const partyContacts = [
            { email: party.email, phone: party.phone },
            ...(party.contacts || []).map((contact) => ({
              email: contact.email,
              phone: contact.phone,
            })),
          ];
          const matchedVendor = vendors.find((vendor) => {
            const vendorContacts = [
              { email: vendor.email, phone: vendor.phone },
              ...(vendor.contacts || []).map((contact) => ({
                email: contact.email,
                phone: contact.phone,
              })),
            ];
            return partyContacts.some((partyContact) =>
              vendorContacts.some((vendorContact) =>
                contactsOverlap(partyContact, vendorContact)
              )
            );
          });
          // Same org already listed as a vendor — skip duplicate row.
          if (matchedVendor) continue;

          const alreadyByContact = vendorMatchesRef.current.some((match) => {
            const vendorContacts = [
              {
                email: match.vendor.email,
                phone: match.vendor.phone || match.vendor.whatsappId,
              },
              ...(match.vendor.contacts || []).map((contact) => ({
                email: contact.email,
                phone: contact.phone,
              })),
            ];
            return partyContacts.some((partyContact) =>
              vendorContacts.some((vendorContact) =>
                contactsOverlap(partyContact, vendorContact)
              )
            );
          });

          hits.push({
            kind: "client",
            key: `client:${party.id}`,
            name: party.tradeName || party.legalName,
            subtitle: [
              party.isVendor || party.type === "VENDOR" || party.type === "BOTH"
                ? "Client · also marked vendor"
                : "Client",
              party.code || null,
              party.email || party.phone || "No contact on file",
            ]
              .filter(Boolean)
              .join(" · "),
            already: alreadyByContact,
            party,
          });
        }

        setDirectoryHits(hits);
      } catch {
        if (!cancelled) setDirectoryHits([]);
      } finally {
        if (!cancelled) setVendorSearchBusy(false);
      }
    }, vendorSearch.trim() ? 220 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addVendorOpen, vendorSearch, addedVendorIdsKey]);

  function resetDirectoryPanel() {
    setAddVendorOpen(false);
    setVendorSearch("");
    setDirectoryHits([]);
    setDirectoryError("");
    setPendingClient(null);
  }

  function formatVendorCreateError(payload: unknown): string {
    if (!payload || typeof payload !== "object") {
      return "Could not add client as vendor";
    }
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string") return error;
    if (error && typeof error === "object") {
      const flat = error as {
        formErrors?: string[];
        fieldErrors?: Record<string, string[] | undefined>;
      };
      const messages = [
        ...(flat.formErrors || []),
        ...Object.values(flat.fieldErrors || {}).flatMap(
          (values) => values || []
        ),
      ].filter(Boolean);
      if (messages[0]) return messages[0];
    }
    return "Could not add client as vendor";
  }

  function partyHasReachableContact(party: PartyDirectoryRow) {
    if (String(party.email || "").trim() || String(party.phone || "").trim()) {
      return true;
    }
    return (party.contacts || []).some(
      (contact) =>
        String(contact.email || "").trim() || String(contact.phone || "").trim()
    );
  }

  function intakeVendorFromDirectory(vendor: VendorDirectoryRow) {
    if (vendorMatches.some((match) => match.vendor.id === vendor.id)) {
      resetDirectoryPanel();
      return;
    }
    const lines =
      (requirements.length > 0
        ? requirements
        : rfq
          ? extractRfqItems(rfq.parsedSpecs, rfq.rawText)
          : []
      ).map((item) => ({
        lineNumber: item.lineNumber,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
      }));
    const match = vendorDirectoryToMatch(vendor, {
      productKey: vendorProductKey || "manual",
      lines,
    });
    manualVendorIdsRef.current.add(vendor.id);
    setVendorMatches((prev) => [...prev, match]);
    resetDirectoryPanel();
    setError("");
  }

  async function createVendorFromParty(
    party: PartyDirectoryRow,
    contactOverride?: { phone?: string; email?: string }
  ) {
    const primaryContact =
      (party.contacts || []).find((contact) => contact.isPrimary) ||
      (party.contacts || [])[0];
    const phone = String(
      contactOverride?.phone || party.phone || primaryContact?.phone || ""
    ).trim();
    const email = String(
      contactOverride?.email || party.email || primaryContact?.email || ""
    ).trim();
    if (!phone && !email) {
      setDirectoryError("Add a phone or email to use this client as a vendor.");
      return;
    }

    // Prefer an existing vendor with the same phone/email before creating one.
    const lookupParams = new URLSearchParams({
      active: "true",
      list: "1",
      limit: "25",
    });
    const lookupQ = email || phoneTail(phone) || party.legalName.trim();
    if (lookupQ) lookupParams.set("q", lookupQ);
    const existingRes = await fetch(`/api/vendors?${lookupParams}`);
    const existingData = await existingRes.json().catch(() => []);
    const existingVendors = (
      Array.isArray(existingData) ? existingData : []
    ) as VendorDirectoryRow[];
    const partyContacts = [
      { email, phone },
      { email: party.email, phone: party.phone },
      ...(party.contacts || []).map((contact) => ({
        email: contact.email,
        phone: contact.phone,
      })),
    ];
    const existing = existingVendors.find((vendor) => {
      const vendorContacts = [
        { email: vendor.email, phone: vendor.phone },
        ...(vendor.contacts || []).map((contact) => ({
          email: contact.email,
          phone: contact.phone,
        })),
      ];
      return partyContacts.some((partyContact) =>
        vendorContacts.some((vendorContact) =>
          contactsOverlap(partyContact, vendorContact)
        )
      );
    });
    if (existing) {
      intakeVendorFromDirectory(existing);
      return;
    }

    const category =
      rfq?.parsedCategory &&
      rfq.parsedCategory !== "Misc" &&
      rfq.parsedCategory !== "General / Uncategorized"
          ? rfq.parsedCategory
          : "Misc";
    const createRes = await fetch("/api/vendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: party.tradeName || party.legalName,
        phone,
        email,
        whatsappId: "",
        preferredChannel: "EMAIL",
        active: true,
        categories: [
          {
            category,
            subcategory: "",
            keywords: [party.legalName, party.code || ""]
              .filter(Boolean)
              .map((value) => String(value).toLowerCase()),
          },
        ],
        contacts: [
          {
            name: primaryContact?.name || party.legalName,
            email,
            phone,
            role: "",
            isPrimary: true,
          },
          ...(party.contacts || [])
            .filter(
              (contact) =>
                (contact.email || contact.phone) &&
                !contactsOverlap(
                  { email: contact.email, phone: contact.phone },
                  { email, phone }
                )
            )
            .map((contact) => ({
              name: contact.name || party.legalName,
              email: contact.email || "",
              phone: contact.phone || "",
              role: "",
              isPrimary: false,
            })),
        ],
      }),
    });
    const created = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      setDirectoryError(formatVendorCreateError(created));
      return;
    }
    intakeVendorFromDirectory(created as VendorDirectoryRow);
  }

  async function intakeDirectoryHit(hit: DirectoryHit) {
    if (hit.already) return;
    if (hit.kind === "vendor" && hit.vendor) {
      intakeVendorFromDirectory(hit.vendor);
      return;
    }
    if (hit.kind === "client" && hit.matchedVendor) {
      intakeVendorFromDirectory(hit.matchedVendor);
      return;
    }
    const party = hit.party;
    if (!party) return;

    setDirectoryError("");
    if (!partyHasReachableContact(party)) {
      setPendingClient({
        hit,
        phone: "",
        email: "",
      });
      return;
    }

    setAddingDirectoryHit(true);
    try {
      await createVendorFromParty(party);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : "Could not add client as vendor"
      );
    } finally {
      setAddingDirectoryHit(false);
    }
  }

  async function confirmPendingClient() {
    if (!pendingClient?.hit.party) return;
    const phone = pendingClient.phone.trim();
    const email = pendingClient.email.trim();
    if (!phone && !email) {
      setDirectoryError("Add a phone or email to continue.");
      return;
    }
    setAddingDirectoryHit(true);
    setDirectoryError("");
    try {
      await createVendorFromParty(pendingClient.hit.party, { phone, email });
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : "Could not add client as vendor"
      );
    } finally {
      setAddingDirectoryHit(false);
    }
  }

  const loadMarketplacePrices = useCallback(
    async (refresh = false) => {
      setMarketplaceLoading(true);
      setMarketplaceError("");
      try {
        const url = refresh
          ? `/api/rfqs/${id}/marketplace-prices?refresh=true`
          : `/api/rfqs/${id}/marketplace-prices`;
        const res = await fetch(url);
        const data = await parseApiJson<{ error?: string } & MarketplaceComparison>(
          res,
          "Could not fetch marketplace prices"
        );
        setMarketplaceFetched(true);
        if (!res.ok) {
          setMarketplaceError(
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Could not fetch marketplace prices"
          );
          return;
        }
        setMarketplace(data);
      } catch (err) {
        setMarketplaceFetched(true);
        setMarketplaceError(
          userFacingFetchError(err, "Could not fetch marketplace prices")
        );
      } finally {
        setMarketplaceLoading(false);
      }
    },
    [id]
  );

  // Progressive boot: paint core RFQ as soon as it returns; matches/vendors
  // fill section skeletons independently (do not gate Re-parse on them).
  useEffect(() => {
    setWorkspaceInventoryEnabled(true);
    let cancelled = false;
    const controller = new AbortController();
    rfqBootAbortRef.current = controller;
    const bootSeq = ++loadSeqRef.current;
    const vendorSeq = ++vendorLoadSeqRef.current;

    setLoading(true);
    setMatchesLoading(true);
    setVendorsLoading(true);
    setError("");
    setVendorError("");
    setRfq(null);
    setMatches([]);
    setItemMatches([]);
    setRequirements([]);
    setKeywords([]);
    setSelected(new Set());
    setLineSelection({});
    setLineVendorSelection({});
    setExtraMatchesByLine({});
    setVendorMatches([]);
    setVendorProductKey("");
    manualVendorIdsRef.current = new Set();
    setMarketplace(null);
    setMarketplaceFetched(false);
    setMarketplaceError("");
    selectionsHydrated.current = false;
    setSelectionsSettled(false);
    skipNextSave.current = true;
    selectionDirtyRef.current = false;
    touchedLinesRef.current = new Set();
    addedLinesRef.current = [];
    setAddedLines([]);
    setAcceptUndo(null);
    setAcceptNotice("");

    const rfqPromise = fetch(`/api/rfqs/${id}`, { signal: controller.signal });
    let matchesFastPromise:
      | Promise<RfqMatchesPayload & { ok: boolean }>
      | undefined;

    rfqPromise.then((rfqRes) => {
      if (
        cancelled ||
        bootSeq !== loadSeqRef.current ||
        !rfqRes.ok
      ) {
        return;
      }
      matchesFastPromise = queryClient.fetchQuery({
        queryKey: rfqKeys.matches(id, true),
        queryFn: ({ signal }) => fetchRfqMatches(id, { skipAi: true, signal }),
        staleTime: 60_000,
      });
      void bootVendors();
    });

    function applyMatchPayload(
      matchData: {
        keywords?: string[];
        matches?: ProductMatch[];
        itemMatches?: RequirementMatch[];
        requirements?: RfqRequirementItem[];
      },
      selections: ProductSelections | null | undefined,
      opts?: { hydrateSelections?: boolean; matchesOnly?: boolean }
    ) {
      const list = (matchData.matches || []) as ProductMatch[];
      const perItem = (matchData.itemMatches || []) as RequirementMatch[];
      const reqs = (matchData.requirements || []) as RfqRequirementItem[];
      let added = addedLinesRef.current;
      if (opts?.hydrateSelections !== false && !opts?.matchesOnly) {
        added = asAddedLinesFromSelections(selections?.addedLines);
        addedLinesRef.current = added;
        setAddedLines(added);
      }
      const merged = mergeAddedRequirementLines(perItem, reqs, added);
      setKeywords(matchData.keywords || []);
      setMatches(list);
      setItemMatches(merged.items);
      setRequirements(merged.requirements);
      if (opts?.matchesOnly) {
        return;
      }
      if (opts?.hydrateSelections !== false) {
        applySavedSelections(selections ?? null, list, merged.items);
        setExpandedSearchLine(null);
        selectionsHydrated.current = true;
        setSelectionsSettled(true);
        return;
      }

      const reconciled = reconcileSettledLineSelection({
        previousSelection: lineSelectionRef.current,
        previousItems: itemMatchesRef.current.map((item) => ({
          lineNumber: item.lineNumber,
          matches: [...(extrasRef.current[item.lineNumber] || []), ...item.matches],
        })),
        nextItems: merged.items.map((item) => ({
          lineNumber: item.lineNumber,
          requirementText: requirementMatchText(item.requirement),
          matches: item.matches,
        })),
        extraIdsByLine: Object.fromEntries(
          Object.entries(extrasRef.current).map(([key, rows]) => [
            Number(key),
            rows.map((row) => row.product.id),
          ])
        ),
        touchedLines: [...touchedLinesRef.current],
        confirmedLines: confirmedLinesRef.current,
        stockLookup: catalogStockLookup,
      });
      if (reconciled.pinFromPrevious.length > 0) {
        setExtraMatchesByLine((prev) => {
          const next = { ...prev };
          for (const pin of reconciled.pinFromPrevious) {
            const rows = next[pin.lineNumber] ?? [];
            if (!rows.some((row) => row.product.id === pin.match.product.id)) {
              next[pin.lineNumber] = [pin.match, ...rows];
            }
          }
          return next;
        });
      }
      skipNextSave.current = true;
      selectionDirtyRef.current = false;
      setLineSelection(reconciled.lineSelection);
      setSelectionSource((prev) => {
        const next = { ...prev };
        for (const lineStr of Object.keys(reconciled.lineSelection)) {
          const line = Number(lineStr);
          if (!Number.isFinite(line) || next[line]) continue;
          next[line] = "auto";
        }
        return next;
      });
      setSelected(new Set(Object.values(reconciled.lineSelection)));
    }

    async function bootRfq() {
      try {
        const rfqRes = await rfqPromise;
        if (cancelled || bootSeq !== loadSeqRef.current) return;

        if (!rfqRes.ok) {
          const data = await parseApiJson<{ error?: string }>(
            rfqRes,
            rfqRes.status === 404 ? "RFQ not found" : "Could not open RFQ"
          ).catch(() => ({ error: undefined as string | undefined }));
          if (cancelled || bootSeq !== loadSeqRef.current) return;
          setRfq(null);
          setError(
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : rfqRes.status === 404
                ? "RFQ not found"
                : "Could not open RFQ"
          );
          setLoading(false);
          setMatchesLoading(false);
          setVendorsLoading(false);
          controller.abort();
          return;
        }

        const rfqData = await parseApiJson<RfqDetail>(rfqRes, "Could not open RFQ");
        if (cancelled || bootSeq !== loadSeqRef.current) return;
        setRfq(rfqData);
        setLoading(false);
        return rfqData;
      } catch (err) {
        if (cancelled || bootSeq !== loadSeqRef.current) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(userFacingFetchError(err, "Could not open RFQ"));
        setLoading(false);
        setMatchesLoading(false);
        setVendorsLoading(false);
      }
    }

    async function bootMatches(rfqData: RfqDetail) {
      const selections = rfqData.productSelections;
      try {
        const fastData = await (matchesFastPromise ??
          queryClient.fetchQuery({
            queryKey: rfqKeys.matches(id, true),
            queryFn: ({ signal }) => fetchRfqMatches(id, { skipAi: true, signal }),
            staleTime: 60_000,
          }));
        if (cancelled || bootSeq !== loadSeqRef.current) return;
        if (fastData.ok) {
          const list = (fastData.matches || []) as ProductMatch[];
          const perItem = (fastData.itemMatches || []) as RequirementMatch[];
          const reqs = (fastData.requirements || []) as RfqRequirementItem[];
          const added = asAddedLinesFromSelections(selections?.addedLines);
          const merged = mergeAddedRequirementLines(perItem, reqs, added);
          const prefetchIds = collectRfqWorkspaceProductIds({
            matches: list,
            itemMatches: merged.items,
            extraMatchesByLine: {},
            lineSelection: selections?.lineSelection || {},
            productSelections: selections ?? null,
          });
          const prefetchKey = stableSortedProductIdsKey(prefetchIds);
          if (
            prefetchKey &&
            !cancelled &&
            bootSeq === loadSeqRef.current
          ) {
            void queryClient.prefetchQuery({
              queryKey: rfqKeys.inventoryBalances(prefetchKey),
              queryFn: ({ signal }) =>
                fetchInventoryBalancesMap(prefetchKey, signal),
              staleTime: 120_000,
            });
          }
          applyMatchPayload(
            fastData as {
              keywords?: string[];
              matches?: ProductMatch[];
              itemMatches?: RequirementMatch[];
              requirements?: RfqRequirementItem[];
            },
            selections
          );
          setMatchesLoading(false);
          if (rfqData.parsedCategory && !rfqData.parseError) {
            void loadMarketplacePrices();
          }
          if (!fastData.aiEligible) return;
        } else {
          setError(
            typeof fastData.error === "string"
              ? fastData.error
              : "Could not match catalog products"
          );
          applyMatchPayload(
            {
              keywords: [],
              matches: [],
              itemMatches: [],
              requirements: [],
            },
            selections
          );
          setMatchesLoading(false);
          return;
        }
      } catch (err) {
        if (cancelled || bootSeq !== loadSeqRef.current) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(userFacingFetchError(err, "Could not match catalog products"));
        applyMatchPayload(
          {
            keywords: [],
            matches: [],
            itemMatches: [],
            requirements: [],
          },
          selections
        );
        setMatchesLoading(false);
        return;
      }

      // Background AI re-rank — upgrades ordering without blocking the pane.
      try {
        const fullData = await queryClient.fetchQuery({
          queryKey: rfqKeys.matches(id, false),
          queryFn: ({ signal }) => fetchRfqMatches(id, { signal }),
          staleTime: 60_000,
        });
        if (cancelled || bootSeq !== loadSeqRef.current) return;
        if (fullData.ok && fullData.reranked) {
          applyMatchPayload(
            fullData as {
              keywords?: string[];
              matches?: ProductMatch[];
              itemMatches?: RequirementMatch[];
              requirements?: RfqRequirementItem[];
            },
            selections,
            { matchesOnly: true }
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Keep weighted matches if re-rank fails.
      }
    }

    async function bootVendors() {
      try {
        const vendorsRes = await fetch(`/api/rfqs/${id}/vendors`, {
          signal: controller.signal,
        });
        if (cancelled || vendorSeq !== vendorLoadSeqRef.current) return;
        const vendorData = await parseApiJson<{
          matches?: VendorMatch[];
          productKey?: string;
          error?: string;
        }>(vendorsRes, "Could not match vendors");
        if (cancelled || vendorSeq !== vendorLoadSeqRef.current) return;
        if (vendorsRes.ok) {
          setVendorMatches(vendorData.matches || []);
          setVendorProductKey(vendorData.productKey || "");
          setVendorError("");
        } else {
          setVendorError(
            typeof vendorData.error === "string" && vendorData.error.trim()
              ? vendorData.error
              : "Could not match vendors"
          );
        }
      } catch (err) {
        if (cancelled || vendorSeq !== vendorLoadSeqRef.current) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setVendorError(userFacingFetchError(err, "Could not match vendors"));
      } finally {
        if (!cancelled && vendorSeq === vendorLoadSeqRef.current) {
          setVendorsLoading(false);
        }
      }
    }

    void (async () => {
      const rfqData = await bootRfq();
      if (cancelled || bootSeq !== loadSeqRef.current || !rfqData) return;
      void bootMatches(rfqData);
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (rfqBootAbortRef.current === controller) {
        rfqBootAbortRef.current = null;
      }
    };
  }, [id, applySavedSelections, loadMarketplacePrices, queryClient]);

  useEffect(() => {
    if (!selectionsHydrated.current || !id) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    if (!selectionDirtyRef.current) return;

    if (selectionSaveTimeoutRef.current) {
      clearTimeout(selectionSaveTimeoutRef.current);
    }
    selectionSaveTimeoutRef.current = setTimeout(() => {
      selectionSaveTimeoutRef.current = null;
      flushProductSelections();
    }, 450);

    return () => {
      if (selectionSaveTimeoutRef.current) {
        clearTimeout(selectionSaveTimeoutRef.current);
        selectionSaveTimeoutRef.current = null;
      }
    };
  }, [
    id,
    selected,
    lineSelection,
    selectionSource,
    lineVendorSelection,
    extraMatchesByLine,
    matches,
    addedLines,
    flushProductSelections,
  ]);

  useEffect(() => {
    const flush = () => flushProductSelections({ keepalive: true });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushProductSelections]);

  useEffect(() => {
    if (
      rfq?.parsedCategory &&
      !marketplaceFetched &&
      !marketplaceLoading &&
      !loading &&
      !rfq.parseError
    ) {
      const timeout = setTimeout(() => void loadMarketplacePrices(), 0);
      return () => clearTimeout(timeout);
    }
  }, [
    rfq?.parsedCategory,
    rfq?.parseError,
    loading,
    marketplaceFetched,
    marketplaceLoading,
    loadMarketplacePrices,
  ]);

  async function reparse() {
    const parsedItemsPreview = extractRfqItems(rfq?.parsedSpecs ?? null, rfq?.rawText ?? "");
    const manualWarning = reparseManualLinesWarning(
      addedLinesRef.current,
      parsedItemsPreview
    );
    if (manualWarning && !window.confirm(manualWarning)) {
      return;
    }
    setBusy("parse");
    setMatchesLoading(true);
    setError("");
    clearRfqVendorMatchClientCache(id);
    try {
      const res = await fetch(`/api/rfqs/${id}/parse`, { method: "POST" });
      const data = await parseApiJson<Partial<RfqDetail> & { error?: string }>(
        res,
        "Parse failed"
      );
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Parse failed");
        setMatchesLoading(false);
        return;
      }
      const nextSelections =
        data.productSelections === undefined
          ? rfq?.productSelections ?? null
          : data.productSelections;
      const rawText = data.rawText ?? rfq?.rawText ?? "";
      setRfq((prev) => ({
        ...prev!,
        ...data,
        // Prefer server value so cleared selections after line changes stick.
        productSelections: nextSelections ?? null,
        messages: data.messages ?? prev?.messages ?? [],
        quotes: data.quotes ?? prev?.quotes ?? [],
      }));
      const parsedItems = extractRfqItems(data.parsedSpecs ?? null, rawText);
      setRequirements(parsedItems);
      setItemMatches(
        parsedItems.map((requirement) => ({
          lineNumber: requirement.lineNumber,
          requirement,
          keywords: [],
          matches: [],
        }))
      );
      if (!nextSelections) {
        setSelected(new Set());
        setLineSelection({});
        setLineVendorSelection({});
        setExtraMatchesByLine({});
        setAddedLines([]);
        addedLinesRef.current = [];
      }
      clearRecoreDraftsForRfq(id);
      setBusy("");
      try {
        await queryClient.invalidateQueries({ queryKey: rfqKeys.matches(id, true) });
        const matchData = await queryClient.fetchQuery({
          queryKey: rfqKeys.matches(id, true),
          queryFn: ({ signal }) => fetchRfqMatches(id, { skipAi: true, signal }),
          staleTime: 60_000,
        });
        if (matchData.ok) {
          const list = (matchData.matches || []) as ProductMatch[];
          const perItem = (matchData.itemMatches || []) as RequirementMatch[];
          const reqs = (matchData.requirements || []) as RfqRequirementItem[];
          const added = nextSelections?.addedLines
            ? asAddedLinesFromSelections(nextSelections.addedLines)
            : addedLinesRef.current;
          addedLinesRef.current = added;
          setAddedLines(added);
          const merged = mergeAddedRequirementLines(perItem, reqs, added);
          setKeywords(matchData.keywords || []);
          setMatches(list);
          setItemMatches(merged.items);
          setRequirements(merged.requirements);
          applySavedSelections(nextSelections, list, merged.items);
          selectionsHydrated.current = true;
          setExpandedSearchLine(null);
        } else if (typeof matchData.error === "string") {
          setError(matchData.error);
        }
        if (matchData.ok && matchData.aiEligible) {
          void queryClient
            .fetchQuery({
              queryKey: rfqKeys.matches(id, false),
              queryFn: ({ signal }) => fetchRfqMatches(id, { signal }),
              staleTime: 60_000,
            })
            .then((fullData) => {
              if (!fullData.ok || !fullData.reranked) return;
              const perItem = (fullData.itemMatches || []) as RequirementMatch[];
              const reqs = (fullData.requirements || []) as RfqRequirementItem[];
              const added = addedLinesRef.current;
              const merged = mergeAddedRequirementLines(perItem, reqs, added);
              setKeywords(fullData.keywords || []);
              setMatches((fullData.matches || []) as ProductMatch[]);
              setItemMatches(merged.items);
              setRequirements(merged.requirements);
            })
            .catch(() => undefined);
        }
      } catch (err) {
        setError(userFacingFetchError(err, "Could not match catalog products"));
      } finally {
        setMatchesLoading(false);
      }
      clearRfqVendorMatchClientCache(id);
      void loadVendorMatches();
      setMarketplaceFetched(false);
      setMarketplace(null);
      void loadMarketplacePrices();
    } catch (err) {
      setError(userFacingFetchError(err, "Parse failed"));
      setMatchesLoading(false);
    } finally {
      setBusy("");
    }
  }

  function workspaceQuoteLines() {
    const rows: Array<{
      rfqLineId?: number;
      productId: string | null;
      customLine?: boolean;
      qty: number;
      unitPrice?: number;
      costPrice?: number;
      costVendorName?: string;
      aliasName?: string;
      unit?: string;
    }> = [];

    const pushLine = (
      lineNum: number,
      requirement: RfqRequirementItem,
      selectedPid: string | undefined
    ) => {
      const allLineMatches = [
        ...(itemMatches.find((im) => im.lineNumber === lineNum)?.matches || []),
        ...(extraMatchesByLine[lineNum] || []),
      ];
      const picked = selectedPid
        ? allLineMatches.find((m) => m.product.id === selectedPid)
        : undefined;
      const vendorIdSelected = lineVendorSelection[lineNum];
      const vendorMatch = vendorIdSelected
        ? vendorMatches.find((m) => m.vendor.id === vendorIdSelected)
        : undefined;
      const vendorPriceOptions = vendorsWithPriceForLine(vendorMatches, lineNum);
      const vendorLineCost =
        (vendorMatch ? vendorUnitCostForLine(vendorMatch, lineNum) : null) ??
        [...vendorPriceOptions].sort((a, b) => a.unitPrice - b.unitPrice)[0];
      const last = picked?.product.lastPrice;
      const offer = picked?.product.offerPrice;
      const catalogPrice =
        last != null && last > 0 ? last : offer != null && offer > 0 ? offer : undefined;
      const sheetPrice =
        requirement.unitPrice != null && requirement.unitPrice > 0
          ? requirement.unitPrice
          : undefined;
      const unitPrice = sheetPrice ?? catalogPrice ?? vendorLineCost?.unitPrice;
      rows.push({
        rfqLineId: lineNum,
        productId: selectedPid || null,
        ...(!selectedPid ? { customLine: true as const } : {}),
        qty: requirement.quantity > 0 ? requirement.quantity : 1,
        aliasName: requirement.description,
        unit: requirement.unit,
        ...(unitPrice != null && unitPrice > 0 ? { unitPrice } : {}),
        ...(vendorLineCost
          ? {
              costPrice: vendorLineCost.unitPrice,
              costVendorName: vendorLineCost.vendorName,
            }
          : {}),
      });
    };

    if (itemMatches.length > 0) {
      for (const item of itemMatches) {
        pushLine(item.lineNumber, item.requirement, lineSelection[item.lineNumber]);
      }
    } else {
      for (const pid of selected) {
        rows.push({ productId: pid, qty: 1 });
      }
    }
    return rows;
  }

  async function convertToQuote(opts?: { forceNew?: boolean; confirmSync?: boolean }) {
    setBusy("quote");
    setError("");

    try {
      const lines = workspaceQuoteLines();
      const syncDraft = Boolean(draftQuote) && !opts?.forceNew;
      const dirtySelections =
        selectionsHydrated.current && selectionDirtyRef.current
          ? buildRfqProductSelectionsPayload({
              lineSelection,
              selectionSource,
              lineVendorSelection,
              selectedIds: selected,
              extraMatchesByLine,
              matches,
              addedLines,
              clearedLineNumbers: clearedLineNumbersRef.current,
            })
          : undefined;
      if (dirtySelections) selectionDirtyRef.current = false;
      const payload =
        lines.length > 0
          ? {
              lines,
              syncDraft,
              ...(dirtySelections ? { productSelections: dirtySelections } : {}),
            }
          : {
              productIds: [...selected],
              syncDraft,
              ...(dirtySelections ? { productSelections: dirtySelections } : {}),
            };

      if (syncDraft && !opts?.confirmSync && lines.length > 0) {
        const previewRes = await fetch(`/api/rfqs/${id}/convert-quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, preview: true }),
        });
        const previewData = await parseApiJson<{
          preview?: {
            changes: Array<{
              kind: string;
              rfqLineId?: number;
              aliasName?: string;
              fields?: string[];
            }>;
            lineCount: number;
            unmatchedExisting?: number;
            staleRfqBindings?: number;
          };
          error?: string;
        }>(previewRes, "Could not preview draft sync");
        if (!previewRes.ok) {
          setError(
            typeof previewData.error === "string" && previewData.error.trim()
              ? previewData.error
              : "Could not preview draft sync"
          );
          return;
        }
        if (previewData.preview) {
          if (previewData.preview.changes.length === 0) {
            setDraftSyncPreview(null);
            setDraftSyncUpToDate(true);
            return;
          }
          setDraftSyncUpToDate(false);
          setDraftSyncPreview(previewData.preview);
          return;
        }
      }

      setDraftSyncPreview(null);
      setDraftSyncUpToDate(false);

      const res = await fetch(`/api/rfqs/${id}/convert-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await parseApiJson<{
        id?: string;
        error?: string;
        editorSeed?: { productIds?: string[] };
      }>(res, CONVERT_QUOTE_FAILED_MESSAGE);
      if (!res.ok) {
        setError(userFacingConvertQuoteError(data.error));
        return;
      }
      if (!data.id) {
        setError(CONVERT_QUOTE_FAILED_MESSAGE);
        return;
      }
      setWorkspaceInventoryEnabled(false);
      loadSeqRef.current += 1;
      vendorLoadSeqRef.current += 1;
      rfqBootAbortRef.current?.abort();
      void queryClient.cancelQueries({ queryKey: rfqKeys.all });
      void queryClient.cancelQueries({ queryKey: ["inventory", "balances"] });
      router.push(`/quotes/${data.id}`);
    } catch (err) {
      setError(userFacingFetchError(err, CONVERT_QUOTE_FAILED_MESSAGE));
    } finally {
      setBusy((current) => clearRfqConvertQuoteBusy(current));
    }
  }

  async function setStatus(status: string) {
    try {
      const res = await fetch(`/api/rfqs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await parseApiJson<RfqDetail & { error?: string }>(
        res,
        "Could not update status"
      );
      if (!res.ok) {
        setError(
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Could not update status"
        );
        return;
      }
      setRfq(data);
    } catch (err) {
      setError(userFacingFetchError(err, "Could not update status"));
    }
  }

  function applyProductPrice(productId: string, price: number) {
    const patch = (m: ProductMatch): ProductMatch =>
      m.product.id === productId
        ? {
            ...m,
            product: { ...m.product, offerPrice: price, lastPrice: price },
          }
        : m;
    setItemMatches((prev) =>
      prev.map((item) => ({ ...item, matches: item.matches.map(patch) }))
    );
    setMatches((prev) => prev.map(patch));
    setExtraMatchesByLine((prev) => {
      const next: Record<number, ProductMatch[]> = {};
      for (const [key, list] of Object.entries(prev)) {
        next[Number(key)] = list.map(patch);
      }
      return next;
    });
  }

  function selectedProductForLine(lineNumber: number) {
    const productId = lineSelection[lineNumber];
    if (!productId) return undefined;
    const item = itemMatches.find((im) => im.lineNumber === lineNumber);
    const match = [
      ...(item?.matches || []),
      ...(extraMatchesByLine[lineNumber] || []),
    ].find((m) => m.product.id === productId);
    if (!match) return undefined;
    const last = match.product.lastPrice;
    const offer = match.product.offerPrice;
    return {
      id: match.product.id,
      name: match.product.name,
      offerPrice: last != null && last > 0 ? last : offer,
    };
  }

  function selectVendorCosts(match: VendorMatch) {
    const lineNumbers = vendorPricedLineNumbers(match);
    if (lineNumbers.length === 0) return;
    setLineVendorSelection((prev) => {
      const alreadySelected = lineNumbers.every((line) => prev[line] === match.vendor.id);
      if (alreadySelected) {
        const next = { ...prev };
        for (const line of lineNumbers) {
          if (next[line] === match.vendor.id) delete next[line];
        }
        return next;
      }
      const next = { ...prev };
      for (const line of lineNumbers) next[line] = match.vendor.id;
      return next;
    });
  }

  function toggleProduct(productId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function selectProductForLine(lineNumber: number | undefined, product: PickableProduct) {
    const match: ProductMatch = {
      score: 0,
      matchedTokens: ["picked"],
      product,
    };

    if (lineNumber != null) {
      touchedLinesRef.current.add(lineNumber);
      setExtraMatchesByLine((prev) => {
        const existing = (prev[lineNumber] ?? []).filter((m) => m.product.id !== product.id);
        // Newest manual pick stays at the front so it appears in the visible top row.
        return { ...prev, [lineNumber]: [match, ...existing] };
      });
      selectionDirtyRef.current = true;
      setLineSelection((prev) => {
        const oldPid = prev[lineNumber];
        setSelected((s) => {
          const next = new Set(s);
          if (oldPid) next.delete(oldPid);
          next.add(product.id);
          return next;
        });
        return { ...prev, [lineNumber]: product.id };
      });
      setSelectionSource((prev) => ({ ...prev, [lineNumber]: "manual" }));
      return;
    }

    setMatches((prev) => {
      if (prev.some((m) => m.product.id === product.id)) return prev;
      return [...prev, match];
    });
    setSelected((prev) => new Set(prev).add(product.id));
  }

  function toggleProductForLine(lineNumber: number, productId: string) {
    touchedLinesRef.current.add(lineNumber);
    selectionDirtyRef.current = true;
    setLineSelection((prev) => {
      const current = prev[lineNumber];
      if (current === productId) {
        clearedLineNumbersRef.current.add(lineNumber);
        setSelected((s) => {
          const next = new Set(s);
          next.delete(productId);
          return next;
        });
        const item = itemMatchesRef.current.find((row) => row.lineNumber === lineNumber);
        const suggestedProductIds = new Set(
          (item?.matches || []).map((match) => match.product.id)
        );
        setExtraMatchesByLine((extras) =>
          pruneManualExtrasAfterLineUnselect({
            lineNumber,
            productId,
            extrasByLine: extras,
            suggestedProductIds,
          })
        );
        const rest = { ...prev };
        delete rest[lineNumber];
        setSelectionSource((src) => {
          const next = { ...src };
          delete next[lineNumber];
          return next;
        });
        return rest;
      }
      clearedLineNumbersRef.current.delete(lineNumber);
      setSelected((s) => {
        const next = new Set(s);
        if (current) next.delete(current);
        next.add(productId);
        return next;
      });
      setSelectionSource((src) => ({ ...src, [lineNumber]: "manual" }));
      return { ...prev, [lineNumber]: productId };
    });
  }

  function isLineProductSelected(lineNumber: number, productId: string) {
    return lineSelection[lineNumber] === productId;
  }

  function lineMatches(item: RequirementMatch): ProductMatch[] {
    const extras = extraMatchesByLine[item.lineNumber] || [];
    const seen = new Set<string>();
    // Manual picks first in extras, then suggestions — selected product is pinned on top.
    const all = [...extras, ...item.matches].filter((m) => {
      if (seen.has(m.product.id)) return false;
      seen.add(m.product.id);
      return true;
    });
    const requirementText = requirementMatchText(item.requirement);
    return sortMatchesForWorkspace(all, requirementText, {
      selectedId: lineSelection[item.lineNumber],
      stockLookup: catalogStockLookup,
    });
  }

  function pricedProductIdsForWorkspace(): Set<string> {
    const ids = new Set<string>();
    for (const item of itemMatches) {
      for (const match of lineMatches(item)) {
        if (catalogProductHasListPrice(match.product)) {
          ids.add(match.product.id);
        }
      }
    }
    return ids;
  }

  function attemptSelectProductForLine(
    lineNumber: number,
    product: PickableProduct
  ) {
    const item = itemMatches.find((row) => row.lineNumber === lineNumber);
  const pricedIds = pricedProductIdsForWorkspace();
    const replacingPriced = rfqLineHasPricedCatalogPick({
      lineNumber,
      lineSelection,
      pricedProductIds: pricedIds,
    });
    const currentId = lineSelection[lineNumber];
    if (
      replacingPriced &&
      currentId &&
      currentId !== product.id
    ) {
      const picked = item
        ? lineMatches(item).find((m) => m.product.id === currentId)
        : undefined;
      setCatalogReplaceConfirm({
        lineNumber,
        product,
        existingLabel: picked?.product.name || "the current pick",
      });
      return;
    }
    selectProductForLine(lineNumber, product);
  }

  function addCatalogLineWithProduct(product: PickableProduct) {
    const text = product.name.trim().slice(0, 300) || "Catalog line";
    const lineNumber =
      Math.max(
        0,
        ...itemMatches.map((item) => item.lineNumber),
        ...requirements.map((item) => item.lineNumber),
        ...addedLines.map((item) => item.lineNumber)
      ) + 1;
    const line: RfqRequirementItem = {
      lineNumber,
      description: text,
      quantity: 1,
      unit: product.unit?.trim() || "pcs",
    };
    const nextAdded = [...addedLines, line];
    addedLinesRef.current = nextAdded;
    setAddedLines(nextAdded);
    setRequirements((prev) => [...prev, line]);
    setItemMatches((prev) => [
      ...prev,
      { lineNumber, requirement: line, keywords: [], matches: [] },
    ]);
    touchedLinesRef.current.add(lineNumber);
    selectionDirtyRef.current = true;
    selectProductForLine(lineNumber, product);
  }

  function pickCatalogProduct(product: PickableProduct) {
    const targetLine = resolveGlobalCatalogPickTargetLine(itemMatches);
    if (targetLine == null) {
      addCatalogLineWithProduct(product);
      return;
    }
    attemptSelectProductForLine(targetLine, product);
  }

  function confirmCatalogReplace() {
    if (!catalogReplaceConfirm) return;
    const { lineNumber, product } = catalogReplaceConfirm;
    setCatalogReplaceConfirm(null);
    selectProductForLine(lineNumber, product);
  }

  function openCatalogDraft(input: {
    lineNumber?: number;
    requirement?: CatalogRequirementInput | null;
    query?: string;
    mode?: "no_match" | "alternative";
  }) {
    const query = input.query?.trim() || "";
    const requirement = input.requirement;
    setCatalogDraft({
      lineNumber: input.lineNumber,
      mode: input.mode,
      requirement: {
        description: query || requirement?.description || "New product",
        unit: requirement?.unit,
        brand: requirement?.brand,
        model: requirement?.model,
        code: requirement?.code,
        extraNotes: requirement?.extraNotes,
        category: requirement?.category,
      },
    });
  }

  async function sendRecore(
    vendorId: string,
    productKey: string,
    input: {
      channel: RecoreChannel;
      lineNumbers: number[];
      contactIds: string[];
      subject: string;
      body: string;
    }
  ) {
    setRecoreBusy(vendorId);
    setError("");
    const res = await fetch(`/api/rfqs/${id}/vendors/${vendorId}/recore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productKey,
        channel: input.channel,
        subject: input.subject,
        body: input.body,
        contactIds: input.contactIds,
        ...(input.lineNumbers.length > 0 ? { lineNumbers: input.lineNumbers } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setRecoreBusy("");
    if (!res.ok) {
      const message =
        typeof data.error === "string"
          ? data.error
          : input.channel === "WHATSAPP"
            ? "Could not send WhatsApp Recore"
            : "Could not send Recore email";
      throw new Error(message);
    }
    clearRecoreDraft(id, vendorId);
    setRecoreVendor(null);
    // Soft refresh — keep page mounted; only refresh vendor outreach state.
    await Promise.all([load({ soft: true }), loadVendorMatches({ soft: true })]);
  }

  async function checkVendorReplies() {
    setCheckRepliesBusy(true);
    setCheckRepliesMsg("Checking Outlook for vendor replies…");
    setError("");
    try {
      const res = await fetch(`/api/rfqs/${id}/vendors/check-replies`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCheckRepliesMsg("");
        setError(
          typeof data.error === "string"
            ? data.error
            : "Could not check vendor replies"
        );
        return;
      }
      const priced = (data.results || []).filter(
        (r: { quotedPrice: number | null }) => r.quotedPrice != null
      ).length;
      const reparseUpdated = data.reparseUpdated ?? 0;
      setCheckRepliesMsg(
        `Outlook: scanned ${data.scanned ?? 0}, matched ${data.matched ?? 0}, new ${data.newReplies ?? 0}, priced ${priced}` +
          (reparseUpdated > 0 ? ` · AI re-parsed ${reparseUpdated}` : "")
      );
      // Soft vendor-only refresh — do not remount the RFQ page.
      await loadVendorMatches({ soft: true });
      if ((data.newReplies ?? 0) > 0 || priced > 0 || reparseUpdated > 0) {
        void load({ soft: true });
      }
    } finally {
      setCheckRepliesBusy(false);
    }
  }

  async function sendNegotiation(payload: NegotiateSendPayload) {
    if (!negotiateVendor) return;
    const vendorId = negotiateVendor.vendor.id;
    setNegotiateBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/rfqs/${id}/vendors/${vendorId}/negotiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const flat = data.error?.fieldErrors;
        const fieldMsg =
          flat && typeof flat === "object"
            ? Object.values(flat as Record<string, string[]>)
                .flat()
                .filter(Boolean)[0]
            : null;
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : fieldMsg ||
              data.error?.formErrors?.[0] ||
              "Could not send negotiation"
        );
      }
      const noteForUi =
        payload.mode === "ai"
          ? payload.plainNote
          : payload.plainNote || payload.subject;
      // Optimistic local update so the list updates without a full reload.
      setVendorMatches((prev) =>
        prev.map((match) => {
          if (match.vendor.id !== vendorId) return match;
          const outreach = match.outreach;
          return {
            ...match,
            outreach: outreach
              ? {
                  ...outreach,
                  status:
                    typeof data.status === "string" ? data.status : "NEGOTIATING",
                  negotiatedAt:
                    typeof data.negotiatedAt === "string"
                      ? data.negotiatedAt
                      : outreach.negotiatedAt || new Date().toISOString(),
                  negotiationNote: noteForUi,
                }
              : outreach,
          };
        })
      );
      setNegotiateVendor(null);
      void loadVendorMatches({ soft: true });
      void load({ soft: true });
    } finally {
      setNegotiateBusy(false);
    }
  }

  async function openVendorThread(match: VendorMatch) {
    setThreadVendor(match);
    setThreadLoading(true);
    setThreadData(null);
    try {
      const res = await fetch(
        `/api/rfqs/${id}/vendors/${match.vendor.id}/thread`
      );
      const data = await parseApiJson<{
        vendorName?: string;
        threadRef?: string;
        status?: string;
        messages?: VendorThreadMessage[];
        error?: string;
      }>(res, "Could not load email thread");
      if (!res.ok) {
        setError(
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : "Could not load email thread"
        );
        setThreadVendor(null);
        return;
      }
      setThreadData({
        vendorName: data.vendorName || match.vendor.name,
        threadRef: data.threadRef || "",
        status: data.status || "",
        messages: Array.isArray(data.messages) ? data.messages : [],
      });
    } catch (err) {
      setError(userFacingFetchError(err, "Could not load email thread"));
      setThreadVendor(null);
    } finally {
      setThreadLoading(false);
    }
  }

  const addedLineNumbers = useMemo(
    () => new Set(addedLines.map((line) => line.lineNumber)),
    [addedLines]
  );

  function removeAddedMissingItem(lineNumber: number) {
    if (!addedLineNumbers.has(lineNumber)) return;
    const nextAdded = addedLines.filter((line) => line.lineNumber !== lineNumber);
    addedLinesRef.current = nextAdded;
    setAddedLines(nextAdded);
    setRequirements((prev) => prev.filter((line) => line.lineNumber !== lineNumber));
    setItemMatches((prev) => prev.filter((item) => item.lineNumber !== lineNumber));
    setLineSelection((prev) => {
      const next = { ...prev };
      delete next[lineNumber];
      return next;
    });
    setExpandedSearchLine((current) => (current === lineNumber ? null : current));
    touchedLinesRef.current.delete(lineNumber);
    selectionDirtyRef.current = true;
    selectionPersistSnapshotRef.current = {
      ...selectionPersistSnapshotRef.current,
      addedLines: nextAdded,
    };
    void saveProductSelectionsNow();
  }

  function addMissingItem(description: string): boolean {
    const text = description.trim().slice(0, 300);
    if (!/\S/.test(text)) {
      setMissingItemError("Enter an item name");
      return false;
    }
    if (text.replace(/\s+/g, " ").trim().length < 2) {
      setMissingItemError("Enter at least 2 characters");
      return false;
    }
    const qtyParsed = Number(missingItemQty);
    const qtyFromField =
      Number.isFinite(qtyParsed) && qtyParsed > 0 ? qtyParsed : null;
    setMissingItemError("");
    const parsed = parseQuantityFromDescription(text);
    const lineNumber =
      Math.max(
        0,
        ...itemMatches.map((item) => item.lineNumber),
        ...requirements.map((item) => item.lineNumber),
        ...addedLines.map((item) => item.lineNumber)
      ) + 1;
    const line: RfqRequirementItem = {
      lineNumber,
      description: parsed.description || text,
      quantity:
        qtyFromField ?? (parsed.quantity > 0 ? parsed.quantity : 1),
      unit: missingItemUnit.trim() || parsed.unit || "pcs",
    };
    const nextAdded = [...addedLines, line];
    addedLinesRef.current = nextAdded;
    setAddedLines(nextAdded);
    setRequirements((prev) => [...prev, line]);
    setItemMatches((prev) => [
      ...prev,
      { lineNumber, requirement: line, keywords: [], matches: [] },
    ]);
    setExpandedSearchLine(lineNumber);
    setMissingItemText("");
    setMissingItemQty("1");
    setMissingItemUnit("pcs");
    touchedLinesRef.current.add(lineNumber);
    selectionDirtyRef.current = true;
    selectionPersistSnapshotRef.current = {
      ...selectionPersistSnapshotRef.current,
      addedLines: nextAdded,
    };
    void saveProductSelectionsNow();
    return true;
  }

  function openAcceptStrongReview() {
    const preview = previewStrongMatchesForAccept(
      itemMatches.map((item) => ({
        lineNumber: item.lineNumber,
        requirementText: requirementMatchText(item.requirement),
        matches: lineMatches(item),
      })),
      lineSelection
    );
    if (preview.length === 0) {
      setAcceptReview(null);
      setAcceptUndo(null);
      setAcceptNotice(
        "No high-confidence matches to accept. Low-confidence and spec-mismatched lines stay for review."
      );
      return;
    }
    setAcceptReview(preview);
  }

  function confirmAcceptStrongMatches() {
    if (!acceptReview?.length) return;
    const { next, acceptedLines } = acceptHighConfidenceSelections(
      itemMatches.map((item) => ({
        lineNumber: item.lineNumber,
        requirementText: requirementMatchText(item.requirement),
        matches: lineMatches(item),
      })),
      lineSelection,
      catalogStockLookup
    );
    setAcceptReview(null);
    if (acceptedLines.length === 0) return;
    setAcceptUndo({ ...lineSelection });
    selectionDirtyRef.current = true;
    setLineSelection(next);
    setSelectionSource((prev) => {
      const merged = { ...prev };
      for (const line of acceptedLines) {
        merged[line] = "auto";
      }
      return merged;
    });
    setSelected(new Set(Object.values(next)));
    setAcceptNotice(
      `Accepted ${acceptedLines.length} high-confidence match${
        acceptedLines.length === 1 ? "" : "es"
      }. Undo if a line should stay open. Low-confidence lines were not changed.`
    );
  }

  function undoAccept() {
    if (!acceptUndo) return;
    setLineSelection(acceptUndo);
    setSelected(new Set(Object.values(acceptUndo)));
    setAcceptUndo(null);
    setAcceptNotice("Restored the previous selections.");
  }

  const activeVendorLine = useMemo(() => {
    if (!rfq) return null;
    if (expandedSearchLine != null) {
      const hit =
        itemMatches.find((row) => row.lineNumber === expandedSearchLine)?.requirement ??
        requirements.find((row) => row.lineNumber === expandedSearchLine);
      if (hit) return hit;
    }
    if (focusedVendorLineNumber != null) {
      const hit =
        itemMatches.find((row) => row.lineNumber === focusedVendorLineNumber)?.requirement ??
        requirements.find((row) => row.lineNumber === focusedVendorLineNumber);
      if (hit) return hit;
    }
    const selectedLine = Number(
      Object.entries(lineSelection).sort((a, b) => Number(a[0]) - Number(b[0]))[0]?.[0]
    );
    if (Number.isFinite(selectedLine)) {
      const hit =
        itemMatches.find((row) => row.lineNumber === selectedLine)?.requirement ??
        requirements.find((row) => row.lineNumber === selectedLine);
      if (hit) return hit;
    }
    return itemMatches[0]?.requirement ?? requirements[0] ?? null;
  }, [rfq, expandedSearchLine, focusedVendorLineNumber, itemMatches, lineSelection, requirements]);

  const vendorScopeLineNumber =
    expandedSearchLine ??
    focusedVendorLineNumber ??
    activeVendorLine?.lineNumber ??
    null;

  const vendorPanelMultiLine = itemMatches.length > 1;

  const showVendorLineScopeToggle = useMemo(() => {
    if (!vendorPanelMultiLine || vendorScopeLineNumber == null) return false;
    return rfqVendorPanelNeedsLineScopeToggle(vendorMatches, vendorScopeLineNumber);
  }, [vendorPanelMultiLine, vendorScopeLineNumber, vendorMatches]);

  const displayedVendorMatches = useMemo(() => {
    if (
      vendorListScope === "all" ||
      !vendorPanelMultiLine ||
      vendorScopeLineNumber == null
    ) {
      return vendorMatches;
    }
    return filterVendorMatchesForRfqLine(vendorMatches, vendorScopeLineNumber);
  }, [vendorListScope, vendorPanelMultiLine, vendorScopeLineNumber, vendorMatches]);

  const vendorsForActiveLineCount =
    vendorScopeLineNumber != null
      ? countVendorMatchesForRfqLine(vendorMatches, vendorScopeLineNumber)
      : vendorMatches.length;

  const displayVendorProductKey = useMemo(() => {
    if (activeVendorLine && rfq) {
      return productKeyForLine(activeVendorLine, rfq.parsedCategory);
    }
    return vendorProductKey;
  }, [activeVendorLine, rfq, vendorProductKey]);

  const displayVendorProductKeyLabel = useMemo(() => {
    if (!displayVendorProductKey) return null;
    const preferred =
      activeVendorLine && rfq
        ? resolveLineCategory(activeVendorLine, rfq.parsedCategory)
        : null;
    return formatProductKeyDisplayLabel(displayVendorProductKey, {
      preferredCategory: preferred,
    });
  }, [activeVendorLine, displayVendorProductKey, rfq]);

  if (loading) {
    return (
      <div className="w-full space-y-5 animate-pulse">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-3 w-16 rounded bg-dark-secondary/10" />
            <div className="h-7 w-56 rounded-lg bg-dark-secondary/10" />
            <div className="h-3 w-40 rounded bg-dark-secondary/10" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-full bg-dark-secondary/10" />
            <div className="h-9 w-28 rounded-full bg-dark-secondary/10" />
            <div className="h-9 w-36 rounded-full bg-mid-green/20" />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-28 rounded-2xl border border-light-green/20 bg-white/50"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl border border-light-green/20 bg-white/50" />
      </div>
    );
  }
  if (!rfq) {
    return (
      <SectionNotFound
        title={error || "RFQ not found"}
        backHref="/leads"
        backLabel="Back to leads"
      />
    );
  }

  const meta =
    (rfq.parsedSpecs?._meta as { summary?: string; language?: string; itemCount?: number } | undefined) ||
    {};
  const specsForDisplay = { ...(rfq.parsedSpecs || {}) };
  delete specsForDisplay._meta;
  delete specsForDisplay.items;
  const itemMatchRequirements = itemMatches.map((item) => item.requirement);
  const parsedRequirements = resolveRfqWorkspaceRequirementsForDisplay({
    workspaceRequirements: requirements,
    itemMatchRequirements,
    parsedSpecs: rfq.parsedSpecs,
    rawText: rfq.rawText,
  });
  const aiParseSummary = reconcileHeuristicParseSummary(
    meta.summary,
    parsedRequirements.length
  );
  const requestedProductsCard = rfqRequestedProductsCardCopy({
    workspaceRequirements: requirements,
    itemMatchRequirements,
    parsedSpecs: rfq.parsedSpecs,
    rawText: rfq.rawText,
    catalogMatchCount: matches.length,
  });
  const requestedProductsModalCopyInput = {
    workspaceRequirements: requirements,
    itemMatchRequirements,
    parsedSpecs: rfq.parsedSpecs,
    rawText: rfq.rawText,
    catalogMatchCount: matches.length,
  };
  const quoteCostByLine = parsedRequirements.map((req) => {
    const vendorId = lineVendorSelection[req.lineNumber];
    const match = vendorId
      ? vendorMatches.find((row) => row.vendor.id === vendorId)
      : undefined;
    const cost = match ? vendorUnitCostForLine(match, req.lineNumber) : null;
    const qty = req.quantity > 0 ? req.quantity : 1;
    return {
      lineNumber: req.lineNumber,
      description: req.description,
      qty,
      unit: req.unit,
      cost,
      lineTotal: cost ? cost.unitPrice * qty : null,
    };
  });
  const pricedCostLines = quoteCostByLine.filter((line) => line.lineTotal != null);
  const quoteCostTotal =
    pricedCostLines.length > 0
      ? pricedCostLines.reduce((sum, line) => sum + (line.lineTotal || 0), 0)
      : null;
  const linesMappedCount = Object.keys(lineSelection).length;
  const workspaceCounts = workspaceSelectionCounts({
    items: itemMatches.map((item) => ({
      lineNumber: item.lineNumber,
      requirementText: requirementMatchText(item.requirement),
      matches: lineMatches(item),
    })),
    lineSelection,
    selectionSource,
  });
  const selectionSavedCount = workspaceCounts.saved;
  const selectionSuggestedCount = workspaceCounts.suggested;
  const quoteProductCount =
    itemMatches.length > 0 ? linesMappedCount : selected.size;
  const unmappedCount = workspaceCounts.unmapped;
  const unpricedCount = itemMatches.filter((item) => {
    if (!lineSelection[item.lineNumber]) return false;
    const chosen = selectedProductForLine(item.lineNumber);
    return !chosen || !(chosen.offerPrice > 0);
  }).length;
  const matchesCardProductCount = rfqMatchesCardProductCount(
    matches.length,
    itemMatches.length
  );
  const matchesCardSubtitle = rfqWorkspaceMatchCardSubtitle({
    itemLineCount: itemMatches.length,
    selectedForQuote: quoteProductCount,
    saved: selectionSavedCount,
    suggested: selectionSuggestedCount,
    unmapped: unmappedCount,
    unpriced: unpricedCount,
    flatCatalogMatches: matches.length,
    legacySelectedCount: selected.size,
    keywordCount: keywords.length,
  });
  const commercialAsks = extractCommercialAsks(rfq.rawText || "");
  const originalRfqDisplayText = leadRequirementRawTextForDisplay({
    parsedSpecs: rfq.parsedSpecs,
    rawText: rfq.rawText,
  });
  const draftQuote =
    (rfq.quotes ?? []).find((quote) => quote.status === "DRAFT") ?? null;
  const leadStage = rfq.leadStage || "NEW_LEAD";
  const leadStageLabel =
    LEAD_STAGE_LABELS[leadStage as keyof typeof LEAD_STAGE_LABELS] || leadStage;
  const uncoveredRequirements = parsedRequirements.filter(
    (req) => !itemMatches.some((row) => row.lineNumber === req.lineNumber)
  );
  const missingFromProductsPanel = rfqRequirementsMissingFromProductPanel(
    parsedRequirements,
    itemMatches
  );
  const quoteConvertClickable = rfqConvertQuoteClickable({
    loading,
    hasRfq: Boolean(rfq),
    busy,
  });
  const showCoverageWarning =
    !matchesLoading &&
    selectionsSettled &&
    (uncoveredRequirements.length > 0 || missingFromProductsPanel.length > 0);
  const quoteCreateBlockedReason = loading
    ? "Loading RFQ…"
    : !rfq
      ? "RFQ not loaded"
      : busy && busy !== "quote"
        ? "Please wait…"
        : matchesLoading
          ? "Matches still loading — convert uses current workspace picks"
          : !selectionsSettled
            ? "Selections still settling"
            : "";

  return (
    <div className="w-full space-y-4">
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-light-green/20 bg-background/95 px-3 py-2 backdrop-blur-md">
        <h1 className="min-w-0 truncate text-base font-semibold tracking-tight text-dark-primary">
          {rfq.customerCompany || rfq.customerName || "RFQ"}
        </h1>
        <span className="rounded-full bg-mid-green/15 px-2 py-0.5 text-[11px] font-medium text-dark-primary">
          {leadStageLabel}
        </span>
        <span className="hidden text-xs text-mid-green sm:inline">
          {formatLeadCompactTimestamp(rfq.createdAt)}
          {" · "}
          {rfq.channel.replaceAll("_", " ")}
          {rfq.parsedCategory ? ` · ${rfq.parsedCategory}` : ""}
        </span>
        {showCoverageWarning ? (
          <span className="w-full rounded-md border border-amber-200/80 bg-amber-50 px-2 py-1 text-[11px] text-amber-950 sm:w-auto">
            {Math.max(uncoveredRequirements.length, missingFromProductsPanel.length)} RFQ
            line
            {Math.max(uncoveredRequirements.length, missingFromProductsPanel.length) === 1
              ? ""
              : "s"}{" "}
            not covered in the products panel — review before quoting.
          </span>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setThreadOpen(true)}
            className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium text-mid-green transition hover:bg-light-green/20"
          >
            Thread
            {(rfq.messages ?? []).length > 0 ? (
              <span className="ml-1 tabular-nums text-mid-green/80">
                {(rfq.messages ?? []).length}
              </span>
            ) : null}
          </button>
          {draftQuote ? (
            <Link
              href={`/quotes/${draftQuote.id}`}
              title={`Open draft ${draftQuote.quoteNumber}`}
              className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium text-mid-green transition hover:bg-light-green/20"
            >
              Open draft
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setLinkedQuotesOpen(true)}
            title="View linked quotes"
            className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium text-mid-green transition hover:bg-light-green/20"
          >
            Quotes
            {(rfq.quotes ?? []).length > 0 ? (
              <span className="ml-1 tabular-nums text-mid-green/80">
                {(rfq.quotes ?? []).length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={reparse}
            disabled={!!busy}
            className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium text-mid-green transition hover:bg-light-green/20 disabled:opacity-60"
          >
            {busy === "parse" ? "Parsing…" : "Re-parse"}
          </button>
          {draftQuote ? (
            <button
              type="button"
              onClick={() => void convertToQuote()}
              disabled={!quoteConvertClickable}
              title={
                quoteCreateBlockedReason ||
                `Refresh draft ${draftQuote.quoteNumber} from current matches`
              }
              className="inline-flex h-8 items-center rounded-full bg-mid-green px-3 text-xs font-medium text-background transition hover:bg-dark-secondary disabled:opacity-60"
            >
              {busy === "quote"
                ? "Updating…"
                : quoteProductCount > 0
                    ? `Update draft · ${quoteProductCount} lines`
                    : "Update draft"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void convertToQuote()}
              disabled={!quoteConvertClickable}
              title={
                quoteCreateBlockedReason ||
                "Create a quotation from the selected matches"
              }
              className="inline-flex h-8 items-center rounded-full bg-mid-green px-3 text-xs font-medium text-background transition hover:bg-dark-secondary disabled:opacity-60"
            >
              {busy === "quote"
                ? "Creating…"
                : quoteProductCount > 0
                    ? `New quote · ${quoteProductCount} lines`
                    : "New quote"}
            </button>
          )}
          {draftQuote ? (
            <button
              type="button"
              onClick={() => void convertToQuote({ forceNew: true })}
              disabled={!quoteConvertClickable}
              title={
                quoteCreateBlockedReason ||
                "Create a separate quote instead of updating the draft"
              }
              className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium text-mid-green transition hover:bg-light-green/20 disabled:opacity-60"
            >
              New quote
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setSummaryPanelOpen((open) => !open)}
            aria-expanded={summaryPanelOpen}
            className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition ${
              summaryPanelOpen
                ? "bg-mid-green/15 text-dark-primary"
                : "bg-dark-secondary/[0.05] text-mid-green hover:bg-light-green/20"
            }`}
          >
            {summaryPanelOpen ? "Hide options" : "More options"}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                summaryPanelOpen ? "rotate-180" : ""
              }`}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-dark-primary/10 bg-dark-primary/5 px-3 py-2 text-sm text-dark-primary">
          {error}
        </p>
      ) : null}
      {draftSyncUpToDate ? (
        <p className="rounded-xl border border-light-green/35 bg-light-green/10 px-3 py-2 text-sm text-mid-green">
          Draft is already up to date — nothing to change.
          <button
            type="button"
            onClick={() => setDraftSyncUpToDate(false)}
            className="ml-2 text-xs font-medium text-dark-primary underline"
          >
            Dismiss
          </button>
        </p>
      ) : null}
      {draftSyncPreview ? (
        <div className="rounded-xl border border-mid-green/30 bg-white px-3 py-3 text-xs text-dark-primary shadow-sm">
          <p className="font-medium">
            Update draft? {draftSyncPreview.lineCount} quote line
            {draftSyncPreview.lineCount === 1 ? "" : "s"} after sync.
          </p>
          {(draftSyncPreview.staleRfqBindings ?? 0) > 0 ? (
            <p className="mt-1 text-amber-800">
              {draftSyncPreview.staleRfqBindings} line
              {draftSyncPreview.staleRfqBindings === 1 ? "" : "s"} look out of sync
              with the RFQ — stale quote row bindings will be left unchanged.
            </p>
          ) : null}
          {(draftSyncPreview.unmatchedExisting ?? 0) > 0 ? (
            <p className="mt-1 text-mid-green">
              {draftSyncPreview.unmatchedExisting} existing line
              {draftSyncPreview.unmatchedExisting === 1 ? "" : "s"} could not be
              matched to an RFQ line and will be kept as-is.
            </p>
          ) : null}
          <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto">
            {draftSyncPreview.changes.map((change, index) => (
              <li key={`${change.kind}-${index}`} className="rounded-lg bg-light-green/10 px-2 py-1">
                {change.kind === "add" ? (
                  <>
                    Add line {change.rfqLineId}: {change.aliasName}
                  </>
                ) : change.kind === "update" ? (
                  <>
                    Update line {change.rfqLineId}: {change.aliasName}
                    {change.fields?.length ? ` (${change.fields.join(", ")})` : ""}
                  </>
                ) : (
                  <>Keep {change.aliasName}</>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void convertToQuote({ confirmSync: true })}
              disabled={!!busy}
              className="rounded-full bg-mid-green px-2.5 py-1 font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
            >
              Confirm update
            </button>
            <button
              type="button"
              onClick={() => setDraftSyncPreview(null)}
              className="rounded-full bg-white px-2.5 py-1 font-medium text-mid-green ring-1 ring-light-green/40"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {rfq.parseError && !parseBannerDismissed ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-sm text-amber-950">
          <p className="min-w-0 flex-1">{userFacingParseError(rfq.parseError)}</p>
          <button
            type="button"
            onClick={() => void reparse()}
            disabled={!!busy}
            className="inline-flex h-7 shrink-0 items-center rounded-full bg-mid-green/15 px-2.5 text-xs font-medium text-dark-primary hover:bg-mid-green/25 disabled:opacity-60"
          >
            {busy === "parse" ? "Parsing…" : "Retry parse"}
          </button>
          <button
            type="button"
            onClick={() => setParseBannerDismissed(true)}
            className="inline-flex h-7 shrink-0 items-center rounded-full px-2 text-xs font-medium text-amber-900 hover:bg-amber-100/80"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {summaryPanelOpen ? (
      <div className="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-light-green/25 bg-white/60 p-4 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                Customer
              </h2>
              <p className="mt-1.5 truncate text-sm font-semibold text-dark-primary">
                {rfq.customerCompany || rfq.customerName || "—"}
              </p>
              <p className="mt-1 truncate text-xs text-mid-green">
                {[rfq.customerName, rfq.customerEmail].filter(Boolean).join(" · ") ||
                  "No contact details"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomerDetailsOpen(true)}
              className="shrink-0 rounded-full bg-dark-secondary/[0.05] px-2.5 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
            >
              Details
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-light-green/25 bg-white/60 p-4 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                AI parse
              </h2>
              <p className="mt-1.5 text-sm font-semibold text-dark-primary">
                {rfq.parsedCategory || "Not parsed yet"}
                {rfq.parseConfidence != null ? (
                  <span
                    className="ml-2 text-xs font-normal text-mid-green"
                    title="How sure the parser was about the email. This is not catalog match confidence."
                  >
                    Parse confidence {Math.round(rfq.parseConfidence * 100)}%
                  </span>
                ) : null}
              </p>
              {aiParseSummary ? (
                <p className="mt-1 line-clamp-1 text-xs text-mid-green">{aiParseSummary}</p>
              ) : (
                <p className="mt-1 text-xs text-mid-green">
                  {Object.keys(specsForDisplay).length > 0
                    ? `${Object.keys(specsForDisplay).length} specs extracted`
                    : "No summary yet"}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAiParseDetailsOpen(true)}
              className="shrink-0 rounded-full bg-dark-secondary/[0.05] px-2.5 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
            >
              Details
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-light-green/25 bg-white/60 p-4 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                Requested products
              </h2>
              <p className="mt-1.5 text-sm font-semibold text-dark-primary">
                {requestedProductsCard.headline}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-mid-green">
                {requestedProductsCard.detail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRequestedProductsOpen(true)}
              disabled={requestedProductsCard.detailsDisabled}
              className="shrink-0 rounded-full bg-dark-secondary/[0.05] px-2.5 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Details
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-light-green/25 bg-white/60 p-4 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                Matches
              </h2>
              <p className="mt-1.5 text-sm font-semibold text-dark-primary">
                {matchesLoading || vendorsLoading ? (
                  <span className="font-medium text-mid-green">Loading…</span>
                ) : (
                  <>
                    {matchesCardProductCount} product
                    {matchesCardProductCount === 1 ? "" : "s"}
                    {" · "}
                    {vendorMatches.length} vendor
                    {vendorMatches.length === 1 ? "" : "s"}
                  </>
                )}
              </p>
              <p className="mt-1 truncate text-xs text-mid-green">
                {matchesCardSubtitle}
              </p>
              <p className="mt-2 truncate text-xs text-dark-primary/80">
                {rfq.subject || rfq.rawText || "No raw message"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRawMessageOpen(true)}
              className="shrink-0 rounded-full bg-dark-secondary/[0.05] px-2.5 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
            >
              Message
            </button>
          </div>
        </div>
      </div>
      ) : null}

      <div className="grid w-full items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(13rem,17rem)_minmax(0,1.3fr)_minmax(0,1fr)]">
        <aside className="max-h-[40rem] overflow-y-auto rounded-2xl border border-light-green/25 bg-white/70 p-4 shadow-[0_8px_24px_rgba(11,43,38,0.04)] lg:col-span-2 xl:col-span-1">
          <h2 className="text-sm font-semibold tracking-tight text-dark-primary">
            Original RFQ
          </h2>
          <p className="mt-1 text-xs text-mid-green">
            Source email stays beside the matches. Thread still has the full conversation.
          </p>
          {rfq.subject ? (
            <p className="mt-3 text-sm font-medium text-dark-primary">{rfq.subject}</p>
          ) : null}
          {commercialAsks.length > 0 ? (
            <ul className="mt-3 space-y-1">
              {commercialAsks.map((ask) => (
                <li
                  key={ask}
                  className="rounded-lg bg-light-green/15 px-2.5 py-1.5 text-xs text-dark-primary"
                >
                  {ask}
                </li>
              ))}
            </ul>
          ) : null}
          <pre className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-dark-primary">
            {originalRfqDisplayText.trim() || "No message content."}
          </pre>
        </aside>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-light-green/25 bg-white/60 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex items-center gap-2 border-b border-light-green/20 px-3 py-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-dark-primary">
              Products
            </h2>
            {itemMatches.length > 0 ? (
              <span
                className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] font-medium tabular-nums text-mid-green"
                title="Saved lines are user-confirmed; suggested lines are automatic picks that may change on refresh."
              >
                {selectionSavedCount} saved · {selectionSuggestedCount} suggested
                {unmappedCount > 0 ? ` · ${unmappedCount} unmapped` : ""}
                {unpricedCount > 0 ? ` · ${unpricedCount} unpriced` : ""}
              </span>
            ) : matches.length > 0 ||
              rfqWorkspaceCatalogMatchCount(matches.length, itemMatches.length) > 0 ? (
              <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] font-medium tabular-nums text-mid-green">
                {selected.size}/
                {rfqWorkspaceCatalogMatchCount(matches.length, itemMatches.length)} for quote
              </span>
            ) : (
              <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] font-medium text-mid-green">
                0
              </span>
            )}
            <button
              type="button"
              onClick={openAcceptStrongReview}
              className="ml-auto rounded-full bg-mid-green/15 px-2.5 py-1 text-[11px] font-medium text-dark-primary hover:bg-mid-green/25"
              title="Select every strong, spec-compatible match. Low-confidence and mismatched lines are skipped."
            >
              Accept strong matches
            </button>
            <button
              type="button"
              onClick={() => void loadMatches(rfq.productSelections)}
              className="rounded-full p-1.5 text-mid-green hover:bg-light-green/20"
              aria-label="Refresh suggested products"
              title="Refresh suggested products"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {showCoverageWarning && uncoveredRequirements.length > 0 ? (
            <div className="border-b border-amber-200/80 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              {uncoveredRequirements.length} RFQ line
              {uncoveredRequirements.length === 1 ? "" : "s"} not covered in the
              products panel — review or map them before quoting.
            </div>
          ) : null}
          <div className="border-b border-light-green/15 px-3 py-2">
            {acceptReview && acceptReview.length > 0 ? (
              <div className="mb-2 rounded-xl border border-mid-green/25 bg-white px-2.5 py-2 text-xs text-dark-primary">
                <p className="font-medium">
                  Accept {acceptReview.length} strong match
                  {acceptReview.length === 1 ? "" : "es"}?
                </p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                  {acceptReview.map((row) => (
                    <li key={row.lineNumber} className="rounded-lg bg-light-green/10 px-2 py-1">
                      <span className="font-medium">Line {row.lineNumber}</span> →{" "}
                      {row.productName}
                      <span className="text-mid-green"> · score {row.score}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={confirmAcceptStrongMatches}
                    className="rounded-full bg-mid-green px-2.5 py-1 font-medium text-background hover:bg-dark-secondary"
                  >
                    Accept listed matches
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcceptReview(null)}
                    className="rounded-full bg-white px-2.5 py-1 font-medium text-mid-green ring-1 ring-light-green/40"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
            {catalogReplaceConfirm ? (
              <div className="mb-2 rounded-xl border border-amber-300/60 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
                <p className="font-medium">
                  Line {catalogReplaceConfirm.lineNumber} already has a priced pick (
                  {catalogReplaceConfirm.existingLabel}). Replace with{" "}
                  {catalogReplaceConfirm.product.name}?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={confirmCatalogReplace}
                    className="rounded-full bg-amber-900 px-2.5 py-1 font-medium text-background hover:bg-amber-950"
                  >
                    Replace pick
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogReplaceConfirm(null)}
                    className="rounded-full bg-white px-2.5 py-1 font-medium text-amber-900 ring-1 ring-amber-300/70"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
            {acceptNotice ? (
              <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-light-green/15 px-2.5 py-2 text-xs text-dark-primary">
                <span className="min-w-0 flex-1">{acceptNotice}</span>
                {acceptUndo ? (
                  <button
                    type="button"
                    onClick={undoAccept}
                    className="rounded-full bg-white px-2.5 py-1 font-medium text-mid-green hover:bg-light-green/30"
                  >
                    Undo
                  </button>
                ) : null}
              </div>
            ) : null}
            <form
              className="mb-2 flex flex-col gap-1"
              onSubmit={(event) => {
                event.preventDefault();
                addMissingItem(missingItemText);
              }}
            >
              <div className="flex flex-wrap gap-2">
                <input
                  value={missingItemText}
                  onChange={(event) => {
                    setMissingItemText(event.target.value);
                    if (missingItemError) setMissingItemError("");
                  }}
                  placeholder="Add a line the parser missed"
                  aria-label="Add a missing RFQ line"
                  aria-invalid={missingItemError ? true : undefined}
                  maxLength={300}
                  className="h-8 min-w-0 flex-1 rounded-full border border-light-green/40 bg-white px-3 text-xs text-dark-primary outline-none focus:border-mid-green"
                />
                <input
                  value={missingItemQty}
                  onChange={(event) => setMissingItemQty(event.target.value)}
                  aria-label="Quantity for missing line"
                  inputMode="numeric"
                  className="h-8 w-16 rounded-full border border-light-green/40 bg-white px-2 text-center text-xs text-dark-primary outline-none focus:border-mid-green"
                />
                <input
                  value={missingItemUnit}
                  onChange={(event) => setMissingItemUnit(event.target.value)}
                  aria-label="Unit for missing line"
                  className="h-8 w-16 rounded-full border border-light-green/40 bg-white px-2 text-center text-xs text-dark-primary outline-none focus:border-mid-green"
                />
                <button
                  type="submit"
                  className="h-8 shrink-0 rounded-full bg-mid-green px-3 text-[11px] font-medium text-background hover:bg-dark-secondary"
                >
                  Add missing item
                </button>
              </div>
              {missingItemError ? (
                <p className="text-[11px] text-red-700" role="alert">
                  {missingItemError}
                </p>
              ) : null}
            </form>
            <RfqProductSearch
              inventoryMap={inventoryMap}
              onSelect={pickCatalogProduct}
              placeholder="Search catalog…"
              label="Search catalog"
              onAddMissing={(query) => {
                const unmatched = itemMatches.find((im) => lineMatches(im).length === 0);
                const fallback = unmatched || itemMatches[0];
                openCatalogDraft({
                  lineNumber: fallback?.lineNumber,
                  requirement: fallback?.requirement,
                  query,
                });
              }}
            />
          </div>

          <div className="max-h-[34rem] overflow-y-auto">
            {matchesLoading || busy === "parse" ? (
              <div className="space-y-3 px-3 py-4 animate-pulse" aria-busy="true">
                <p className="text-center text-sm text-mid-green">
                  {busy === "parse" ? "Re-parsing…" : "Matching catalog…"}
                </p>
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-16 rounded-xl border border-light-green/20 bg-dark-secondary/[0.04]"
                  />
                ))}
              </div>
            ) : itemMatches.length > 0 ? (
              <ul className="divide-y divide-light-green/15">
                {itemMatches.map((item) => {
                  const combinedMatches = lineMatches(item);
                  const visible = visibleSuggestions(
                    combinedMatches,
                    lineSelection[item.lineNumber],
                    4
                  );
                  const requirementText = requirementMatchText(item.requirement);
                  return (
                    <li
                      key={item.lineNumber}
                      className={`px-3 py-3 ${
                        focusedVendorLineNumber === item.lineNumber
                          ? "bg-mid-green/[0.06]"
                          : ""
                      }`}
                    >
                      <section
                        className="mb-2 space-y-2"
                        onClick={() => {
                          setFocusedVendorLineNumber(item.lineNumber);
                          setVendorListScope("line");
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setFocusedVendorLineNumber(item.lineNumber);
                            setVendorListScope("line");
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Focus vendors for line ${item.lineNumber}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                            Line {item.lineNumber} · {item.requirement.quantity}{" "}
                            {item.requirement.unit}
                            {focusedVendorLineNumber === item.lineNumber ? (
                              <span className="ml-1.5 normal-case text-dark-primary/80">
                                · vendor scope
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-sm font-medium leading-snug text-dark-primary">
                            {item.requirement.description}
                          </p>
                          {addedLineNumbers.has(item.lineNumber) ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                removeAddedMissingItem(item.lineNumber);
                              }}
                              className="mt-1 text-[11px] font-medium text-rose-700 hover:underline"
                            >
                              Remove added line
                            </button>
                          ) : null}
                          {(() => {
                            const selectedId = lineSelection[item.lineNumber];
                            const picked = selectedId
                              ? combinedMatches.find((m) => m.product.id === selectedId)
                              : undefined;
                            if (!picked) return null;
                            const mismatch = catalogBindingLooksMismatched(
                              requirementText,
                              `${picked.product.name} ${picked.product.description || ""}`
                            );
                            return mismatch ? (
                              <p className="mt-1 text-[11px] font-medium text-amber-800">
                                Selected product may not match size/ports — review before quoting.
                              </p>
                            ) : picked.score < 45 &&
                              selectionSource[item.lineNumber] !== "manual" &&
                              !picked.matchedTokens.includes("saved") ? (
                              <p className="mt-1 text-[11px] text-mid-green">
                                Low-confidence match (score {picked.score}).
                              </p>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex min-w-0 flex-wrap items-center gap-1">
                          {(() => {
                            const kind = workspaceLineSelectionKind({
                              lineNumber: item.lineNumber,
                              requirementText,
                              matches: combinedMatches,
                              lineSelection,
                              selectionSource,
                            });
                            if (kind === "unmapped") return null;
                            const isSuggested = kind === "suggested";
                            const selectedId = lineSelection[item.lineNumber];
                            const pickedProduct = selectedId
                              ? combinedMatches.find((m) => m.product.id === selectedId)?.product
                              : undefined;
                            const noCatalogPrice =
                              pickedProduct != null && catalogSellPrice(pickedProduct) <= 0;
                            return (
                              <>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                    isSuggested
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-mid-green/20 text-dark-primary"
                                  }`}
                                >
                                  {isSuggested ? "Suggested" : "Saved"}
                                </span>
                                {noCatalogPrice ? (
                                  <span
                                    className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900"
                                    title="This catalog SKU has no list/offer/MRP price"
                                  >
                                    No catalog price
                                  </span>
                                ) : null}
                              </>
                            );
                          })()}
                          <Link
                            href={`/admin/vendors?tab=category&q=${encodeURIComponent(
                              item.requirement.description.slice(0, 80)
                            )}`}
                            className="rounded-full px-2 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
                            title="Open vendor mappings for this category"
                          >
                            Vendors
                          </Link>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setFocusedVendorLineNumber(item.lineNumber);
                              setVendorListScope("line");
                              setExpandedSearchLine(item.lineNumber);
                            }}
                            className="rounded-full px-2 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
                          >
                            <Plus className="mr-0.5 inline h-3 w-3" strokeWidth={1.75} />
                            Add alternative
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setFocusedVendorLineNumber(item.lineNumber);
                              setVendorListScope("line");
                              setExpandedSearchLine((current) =>
                                current === item.lineNumber ? null : item.lineNumber
                              );
                            }}
                            title="Search the catalog to replace the selected product"
                            className="rounded-full px-2 py-1 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
                          >
                            {expandedSearchLine === item.lineNumber ? "Close" : "Replace match"}
                          </button>
                        </div>
                      </section>
                      {expandedSearchLine === item.lineNumber ? (
                        <div className="mb-2 rounded-xl bg-light-green/10 p-2">
                          <RfqProductSearch
                            autoFocus
                            requiredQty={item.requirement.quantity}
                            inventoryMap={inventoryMap}
                            placeholder="Search by name or code…"
                            label="Search catalog"
                            onClose={() => setExpandedSearchLine(null)}
                            onSelect={(product) => {
                              attemptSelectProductForLine(item.lineNumber, product);
                              setExpandedSearchLine(null);
                            }}
                            onAddMissing={(query) =>
                              openCatalogDraft({
                                lineNumber: item.lineNumber,
                                requirement: item.requirement,
                                query,
                                mode:
                                  combinedMatches.length > 0 ? "alternative" : undefined,
                              })
                            }
                          />
                        </div>
                      ) : null}
                      {combinedMatches.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-light-green/40 px-3 py-4 text-center">
                          <p className="text-xs text-mid-green">No catalog match</p>
                          <button
                            type="button"
                            onClick={() =>
                              openCatalogDraft({
                                lineNumber: item.lineNumber,
                                requirement: item.requirement,
                              })
                            }
                            className="mt-2 inline-flex h-8 items-center gap-1 rounded-full bg-mid-green px-3 text-xs font-medium text-background hover:bg-dark-secondary"
                          >
                            <Plus className="h-3 w-3" strokeWidth={1.75} />
                            Add to catalog
                          </button>
                        </div>
                      ) : (
                        <ul className="space-y-1">
                          {visible.map((m) => {
                            const chosen = isLineProductSelected(
                              item.lineNumber,
                              m.product.id
                            );
                            const specMismatch = catalogBindingLooksMismatched(
                              requirementText,
                              `${m.product.name} ${m.product.description || ""}`
                            );
                            return (
                              <li
                                key={m.product.id}
                                className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
                                  specMismatch
                                    ? "bg-amber-50 ring-1 ring-amber-300"
                                    : chosen
                                      ? "bg-mid-green/15 ring-1 ring-mid-green/30"
                                      : "hover:bg-light-green/15"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleProductForLine(item.lineNumber, m.product.id)
                                  }
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                      chosen
                                        ? "border-mid-green bg-mid-green text-background"
                                        : "border-light-green/50"
                                    }`}
                                  >
                                    {chosen ? (
                                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                    ) : null}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-dark-primary">
                                      {m.product.code} — {m.product.name}
                                    </span>
                                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-mid-green">
                                      {m.score > 0 ? (
                                        <span title={MATCH_SCORE_TITLE}>Match {m.score}</span>
                                      ) : null}
                                      {specMismatch ? (
                                        <span className="font-medium text-amber-800">
                                          Spec mismatch
                                        </span>
                                      ) : null}
                                      <ProductStockCell
                                        productId={m.product.id}
                                        unit={m.product.unit}
                                        inventoryMap={inventoryMap}
                                        requiredQty={item.requirement.quantity}
                                      />
                                    </span>
                                  </span>
                                </button>
                                <div className="shrink-0">
                                  <ProductLastPriceInput
                                    productId={m.product.id}
                                    value={m.product.lastPrice ?? m.product.offerPrice}
                                    onSaved={(price) =>
                                      applyProductPrice(m.product.id, price)
                                    }
                                  />
                                </div>
                              </li>
                            );
                          })}
                          {combinedMatches.length > visible.length ? (
                            <li className="px-2.5 pt-1 text-[11px] text-mid-green">
                              +{combinedMatches.length - visible.length} more — use Change to
                              search
                            </li>
                          ) : null}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : matches.length === 0 ? (
              <div className="space-y-2 px-3 py-4">
                <p className="text-center text-sm text-mid-green">
                  {keywords.length === 0
                    ? "Parse the RFQ, then search the catalog."
                    : "No catalog matches yet."}
                </p>
                {parsedRequirements.map((req) => (
                  <div
                    key={req.lineNumber}
                    className="flex items-center justify-between gap-2 rounded-xl bg-light-green/10 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-dark-primary">
                        {req.description}
                      </p>
                      <p className="text-[11px] text-mid-green">
                        Line {req.lineNumber} · {req.quantity} {req.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openCatalogDraft({
                          lineNumber: req.lineNumber,
                          requirement: req,
                        })
                      }
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-mid-green px-3 text-xs font-medium text-background hover:bg-dark-secondary"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.75} />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-light-green/15">
                {matches.map((m) => {
                  const chosen = selected.has(m.product.id);
                  return (
                    <li
                      key={m.product.id}
                      className={`flex items-center gap-2 px-3 py-2.5 ${
                        chosen ? "bg-mid-green/15" : "hover:bg-light-green/15"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleProduct(m.product.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            chosen
                              ? "border-mid-green bg-mid-green text-background"
                              : "border-light-green/50"
                          }`}
                        >
                          {chosen ? (
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-dark-primary">
                            {m.product.code} — {m.product.name}
                          </span>
                          <span className="text-[11px] text-mid-green" title={MATCH_SCORE_TITLE}>
                            {m.score > 0 ? `Match ${m.score}` : "Match"}
                          </span>
                        </span>
                      </button>
                      <div className="shrink-0">
                        <ProductLastPriceInput
                          productId={m.product.id}
                          value={m.product.lastPrice ?? m.product.offerPrice}
                          onSaved={(price) => applyProductPrice(m.product.id, price)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-light-green/25 bg-white/60 shadow-[0_8px_24px_rgba(11,43,38,0.04)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-light-green/20 px-3 py-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-dark-primary">
              Vendors
            </h2>
            <span
              className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] font-medium tabular-nums text-mid-green"
              title={
                vendorPanelMultiLine && vendorListScope === "line"
                  ? `${vendorsForActiveLineCount} for this line · ${vendorMatches.length} total`
                  : undefined
              }
            >
              {vendorPanelMultiLine && vendorListScope === "line"
                ? vendorsForActiveLineCount
                : vendorMatches.length}
            </span>
            {showVendorLineScopeToggle ? (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVendorListScope("line")}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    vendorListScope === "line"
                      ? "bg-mid-green/20 text-dark-primary"
                      : "bg-dark-secondary/[0.05] text-mid-green hover:bg-light-green/20"
                  }`}
                >
                  This line ({vendorsForActiveLineCount})
                </button>
                <button
                  type="button"
                  onClick={() => setVendorListScope("all")}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    vendorListScope === "all"
                      ? "bg-mid-green/20 text-dark-primary"
                      : "bg-dark-secondary/[0.05] text-mid-green hover:bg-light-green/20"
                  }`}
                >
                  All lines ({vendorMatches.length})
                </button>
              </div>
            ) : null}
            {displayVendorProductKeyLabel ? (
              <span className="truncate text-[11px] text-mid-green">
                {displayVendorProductKeyLabel}
              </span>
            ) : null}
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (addVendorOpen) {
                    resetDirectoryPanel();
                    return;
                  }
                  setAddVendorOpen(true);
                  setDirectoryError("");
                  setPendingClient(null);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-mid-green/15 px-2.5 text-[11px] font-medium text-dark-primary hover:bg-mid-green/25"
              >
                <Plus className="h-3 w-3" strokeWidth={1.75} />
                Add
              </button>
              <button
                type="button"
                onClick={() => void checkVendorReplies()}
                disabled={checkRepliesBusy}
                className="inline-flex h-8 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-[11px] font-medium text-mid-green hover:bg-light-green/20 disabled:opacity-60"
              >
                {checkRepliesBusy ? "Checking…" : "Check replies"}
              </button>
              <button
                type="button"
                onClick={() => void loadVendorMatches({ soft: true })}
                className="rounded-full p-1.5 text-mid-green hover:bg-light-green/20"
                aria-label="Refresh suggested vendors"
                title="Refresh suggested vendors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {checkRepliesMsg ? (
            <p className="border-b border-light-green/15 px-3 py-2 text-[11px] text-mid-green">
              {checkRepliesMsg}
            </p>
          ) : null}
          {addVendorOpen ? (
            <div className="border-b border-light-green/15 bg-[#f7faf8] px-3 py-3">
              {pendingClient ? (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-mid-green">
                        Contact needed
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-dark-primary">
                        {pendingClient.hit.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-mid-green">
                        This client has no phone or email on file. Add one to use
                        them as a vendor.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingClient(null);
                        setDirectoryError("");
                      }}
                      className="shrink-0 text-[11px] font-medium text-mid-green hover:text-dark-primary"
                    >
                      Back
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={pendingClient.phone}
                      onChange={(event) =>
                        setPendingClient((prev) =>
                          prev ? { ...prev, phone: event.target.value } : prev
                        )
                      }
                      placeholder="Phone"
                      className="h-9 rounded-xl border border-light-green/35 bg-white px-3 text-sm outline-none focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                      autoFocus
                    />
                    <input
                      value={pendingClient.email}
                      onChange={(event) =>
                        setPendingClient((prev) =>
                          prev ? { ...prev, email: event.target.value } : prev
                        )
                      }
                      placeholder="Email"
                      type="email"
                      className="h-9 rounded-xl border border-light-green/35 bg-white px-3 text-sm outline-none focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                    />
                  </div>
                  {directoryError ? (
                    <p className="text-[11px] text-red-700">{directoryError}</p>
                  ) : null}
                  <button
                    type="button"
                    disabled={addingDirectoryHit}
                    onClick={() => void confirmPendingClient()}
                    className="inline-flex h-8 items-center rounded-full bg-mid-green/20 px-3 text-[11px] font-medium text-dark-primary hover:bg-mid-green/30 disabled:opacity-60"
                  >
                    {addingDirectoryHit ? "Adding…" : "Add as vendor"}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-mid-green">
                      Search vendors & clients
                    </p>
                    {addingDirectoryHit ? (
                      <span className="text-[11px] text-mid-green">Adding…</span>
                    ) : null}
                  </div>
                  <div className="relative mt-2">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green/70"
                      strokeWidth={1.75}
                    />
                    <input
                      value={vendorSearch}
                      onChange={(event) => {
                        setVendorSearch(event.target.value);
                        setDirectoryError("");
                      }}
                      placeholder="Name, phone, email, client code…"
                      className="h-9 w-full rounded-xl border border-light-green/35 bg-white pl-8 pr-3 text-sm outline-none focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                      autoFocus
                    />
                  </div>
                  {directoryError ? (
                    <p className="mt-2 text-[11px] text-red-700">{directoryError}</p>
                  ) : null}
                  <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-light-green/25 bg-white">
                    {vendorSearchBusy ? (
                      <p className="px-3 py-5 text-center text-xs text-mid-green">
                        Searching directory…
                      </p>
                    ) : directoryHits.length === 0 ? (
                      <div className="px-3 py-5 text-center">
                        <p className="text-xs font-medium text-dark-primary">
                          No matches
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-mid-green">
                          Try another name, or add the vendor on Vendors / client
                          on Clients first.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-light-green/15">
                        {directoryHits.map((hit) => (
                          <li key={hit.key}>
                            <button
                              type="button"
                              disabled={hit.already || addingDirectoryHit}
                              onClick={() => void intakeDirectoryHit(hit)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-light-green/15 disabled:cursor-default disabled:opacity-55"
                            >
                              <span className="min-w-0">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-medium text-dark-primary">
                                    {hit.name}
                                  </span>
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                      hit.kind === "vendor"
                                        ? "bg-mid-green/15 text-dark-primary"
                                        : "bg-dark-secondary/8 text-mid-green"
                                    }`}
                                  >
                                    {hit.kind === "vendor" ? "Vendor" : "Client"}
                                  </span>
                                </span>
                                <span className="mt-0.5 block truncate text-[11px] text-mid-green">
                                  {hit.subtitle}
                                </span>
                              </span>
                              <span className="shrink-0 text-[11px] font-medium text-mid-green">
                                {hit.already
                                  ? "Added"
                                  : hit.kind === "client"
                                    ? "Use"
                                    : "Add"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : null}

          <div className="max-h-[34rem] overflow-y-auto">
            {vendorsLoading ? (
              <div className="space-y-3 px-3 py-4 animate-pulse" aria-busy="true">
                <p className="text-center text-sm text-mid-green">Matching vendors…</p>
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-16 rounded-xl border border-light-green/20 bg-dark-secondary/[0.04]"
                  />
                ))}
              </div>
            ) : vendorError ? (
              <div className="space-y-3 px-3 py-8 text-center">
                <p className="text-sm text-red-700">{vendorError}</p>
                <button
                  type="button"
                  onClick={() => void loadVendorMatches()}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-mid-green px-3 text-xs font-medium text-background hover:bg-dark-secondary"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  Retry vendor match
                </button>
              </div>
            ) : vendorMatches.length === 0 ? (
              <div className="space-y-3 px-3 py-8 text-center">
                <p className="text-sm text-mid-green">
                  No vendors matched this RFQ automatically.
                </p>
                <button
                  type="button"
                  onClick={() => setAddVendorOpen(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-mid-green px-3 text-xs font-medium text-background hover:bg-dark-secondary"
                >
                  <Plus className="h-3 w-3" strokeWidth={1.75} />
                  Add from directory
                </button>
              </div>
            ) : displayedVendorMatches.length === 0 ? (
              <div className="space-y-3 px-3 py-8 text-center">
                <p className="text-sm font-medium text-dark-primary">
                  No mapped vendors for this line
                </p>
                <p className="text-xs text-mid-green">
                  {vendorScopeLineNumber != null
                    ? `Line ${vendorScopeLineNumber}`
                    : "This line"}{" "}
                  has no category matches yet. Other RFQ lines may still have vendors.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddVendorOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-mid-green px-3 text-xs font-medium text-background hover:bg-dark-secondary"
                  >
                    <Plus className="h-3 w-3" strokeWidth={1.75} />
                    Add from directory
                  </button>
                  {showVendorLineScopeToggle ? (
                    <button
                      type="button"
                      onClick={() => setVendorListScope("all")}
                      className="inline-flex h-8 items-center rounded-full border border-light-green/35 bg-white px-3 text-xs font-medium text-dark-primary hover:bg-light-green/15"
                    >
                      All lines ({vendorMatches.length})
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-light-green/15">
                {displayedVendorMatches.map((match) => {
                  const pricedLines = vendorPricedLineNumbers(match);
                  const costTotal = vendorCostTotal(match);
                  const usingCosts =
                    pricedLines.length > 0 &&
                    pricedLines.every(
                      (lineNumber) => lineVendorSelection[lineNumber] === match.vendor.id
                    );
                  const canNegotiate =
                    Boolean(match.vendor.email) &&
                    costTotal != null &&
                    match.outreach?.status !== "DECLINED";
                  const declined = match.outreach?.status === "DECLINED";
                  const negotiating = match.outreach?.status === "NEGOTIATING";
                  const hasEmail =
                    (match.vendor.contacts || []).some((contact) => contact.email) ||
                    Boolean(match.vendor.email);
                  const hasWhatsApp =
                    (match.vendor.contacts || []).some((contact) => contact.phone) ||
                    Boolean(match.vendor.phone) ||
                    Boolean(match.vendor.whatsappId);
                  const canRecore = hasEmail || hasWhatsApp;
                  const isManual = manualVendorIdsRef.current.has(match.vendor.id);
                  const matchedLineLabel =
                    vendorListScope === "all" && vendorPanelMultiLine
                      ? formatVendorMatchedLinesLabel(
                          vendorDisplayMatchedLineNumbers(match)
                        )
                      : "";
                  return (
                    <li
                      key={match.vendor.id}
                      className={`px-3 py-3 ${usingCosts ? "bg-mid-green/10" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-dark-primary">
                              {match.vendor.name}
                            </p>
                            {isManual ? (
                              <span className="rounded-full bg-dark-secondary/8 px-1.5 py-0.5 text-[10px] font-medium text-mid-green">
                                Added
                              </span>
                            ) : null}
                            {declined ? (
                              <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-800">
                                Declined
                              </span>
                            ) : negotiating ? (
                              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                Negotiating
                              </span>
                            ) : usingCosts ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-mid-green/20 px-1.5 py-0.5 text-[10px] font-medium text-dark-primary">
                                <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                                On quote
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-mid-green">
                            {match.category}
                            {matchedLineLabel ? ` · ${matchedLineLabel}` : ""}
                            {pricedLines.length > 0
                              ? ` · priced ${pricedLines.join(", ")}`
                              : ""}
                            {" · "}
                            {match.vendor.email || match.vendor.phone || "No contact"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            pricedLines.length > 0
                              ? setPriceDetailVendor(match)
                              : undefined
                          }
                          disabled={pricedLines.length === 0}
                          className="shrink-0 text-right disabled:opacity-50"
                          title="View cost by product"
                        >
                          <span className="block text-sm font-semibold tabular-nums text-dark-primary">
                            {costTotal != null ? <Money value={costTotal} /> : "—"}
                          </span>
                          <span className="text-[10px] text-mid-green">
                            {pricedLines.length > 0 ? "View costs" : "No cost"}
                          </span>
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={pricedLines.length === 0}
                          onClick={() => selectVendorCosts(match)}
                          className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium disabled:opacity-50 ${
                            usingCosts
                              ? "bg-mid-green text-background"
                              : "bg-dark-secondary/[0.05] text-mid-green hover:bg-light-green/20"
                          }`}
                        >
                          {usingCosts ? (
                            <>
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                              Using
                            </>
                          ) : (
                            "Use costs"
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={!canRecore || recoreBusy === match.vendor.id}
                          onClick={(event) => {
                            event.currentTarget.blur();
                            setRecoreVendor(match);
                          }}
                          className="inline-flex h-7 items-center rounded-full bg-mid-green/15 px-2.5 text-[11px] font-medium text-dark-primary hover:bg-mid-green/25 disabled:opacity-50"
                        >
                          {recoreBusy === match.vendor.id ? "Sending…" : "Recore"}
                        </button>
                        {match.outreach ? (
                          <button
                            type="button"
                            onClick={() => void openVendorThread(match)}
                            className="inline-flex h-7 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
                          >
                            Thread
                          </button>
                        ) : null}
                        {canNegotiate ? (
                          <button
                            type="button"
                            onClick={() => setNegotiateVendor(match)}
                            className="inline-flex h-7 items-center rounded-full bg-dark-secondary/[0.05] px-2.5 text-[11px] font-medium text-mid-green hover:bg-light-green/20"
                          >
                            Negotiate
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {quoteCostTotal != null ? (
            <div className="border-t border-light-green/20 bg-mid-green/10 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-mid-green">
                  Quote cost
                </p>
                <p className="text-sm font-semibold tabular-nums text-dark-primary">
                  <Money value={quoteCostTotal} />
                </p>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {priceDetailVendor ? (
        <VendorPriceDetailModal
          match={priceDetailVendor}
          selectedByLine={Object.fromEntries(
            (priceDetailVendor.matchedLines || priceDetailVendor.outreach?.quotedLineItems || []).map(
              (line) => [line.lineNumber, selectedProductForLine(line.lineNumber)]
            )
          )}
          onClose={() => setPriceDetailVendor(null)}
          onProductPriceSaved={applyProductPrice}
        />
      ) : null}
      {recoreVendor ? (
        <VendorRecoreLinePickerModal
          match={recoreVendor}
          rfqId={id}
          items={parsedRequirements}
          busy={recoreBusy === recoreVendor.vendor.id}
          onClose={() => setRecoreVendor(null)}
          onSend={async (payload) => {
            try {
              await sendRecore(
                recoreVendor.vendor.id,
                recoreVendor.productKey,
                payload
              );
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Could not send Recore email"
              );
              throw e;
            }
          }}
        />
      ) : null}
      {negotiateVendor ? (
        <VendorNegotiateModal
          match={negotiateVendor}
          busy={negotiateBusy}
          onClose={() => setNegotiateVendor(null)}
          onSend={sendNegotiation}
        />
      ) : null}
      {threadVendor ? (
        <VendorThreadModal
          vendorName={threadData?.vendorName || threadVendor.vendor.name}
          threadRef={threadData?.threadRef || threadVendor.outreach?.threadRef || ""}
          status={threadData?.status || threadVendor.outreach?.status || ""}
          messages={threadData?.messages || []}
          loading={threadLoading}
          onClose={() => {
            setThreadVendor(null);
            setThreadData(null);
          }}
        />
      ) : null}

      <section className="w-full rounded-xl bg-white/50 p-5 shadow-[0_4px_20px_rgba(11,43,38,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-mid-green">Marketplace prices</h2>
            <p className="mt-1 text-xs text-mid-green">
              Each requested line is searched on its own. Best is the lowest price among
              comparable offers, not the cheapest cell in a row.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMarketplacePrices(true)}
            disabled={marketplaceLoading || !rfq.parsedCategory}
            className="rounded-lg border border-light-green/50 bg-white/50 px-3 py-1.5 text-xs hover:bg-light-green/20 disabled:opacity-60"
          >
            {marketplaceLoading ? "Fetching… up to 12s" : "Refresh prices"}
          </button>
        </div>

        {!rfq.parsedCategory ? (
          <p className="mt-3 text-sm text-mid-green">
            Parse the RFQ first to search Amazon, Flipkart, and IndiaMART.
          </p>
        ) : marketplaceLoading && !marketplace ? (
          <p className="mt-3 text-sm text-mid-green">
            Searching marketplaces. A source that is still running after 12 seconds is skipped
            so the rest of the prices can show.
          </p>
        ) : marketplaceError ? (
          <p className="mt-3 text-sm text-dark-primary">{marketplaceError}</p>
        ) : marketplace ? (
          <div className="mt-4 space-y-3">
            {marketplace.needsFetch ? (
              <p className="text-sm text-mid-green">
                No saved marketplace prices yet. Click Refresh prices to fetch from Amazon,
                Flipkart, and IndiaMART (saved until you re-parse or refresh again).
              </p>
            ) : null}
            {marketplace.needsFetch ? null : (
              <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-mid-green">
              <span>
                Search: <span className="font-medium text-dark-primary">{marketplace.query}</span>
              </span>
              {marketplace.cached ? (
                <span className="rounded bg-light-green/25 px-1.5 py-0.5">Saved</span>
              ) : null}
              {marketplace.fetchedAt !== new Date(0).toISOString() ? (
                <span>
                  Fetched {format(new Date(marketplace.fetchedAt), "dd MMM yyyy HH:mm")}
                </span>
              ) : null}
            </div>

            {marketplace.errors && marketplace.errors.length > 0 ? (
              <ul className="space-y-1 text-xs text-dark-primary">
                {marketplace.errors.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            ) : null}

            {(marketplace.lines && marketplace.lines.length > 0
              ? marketplace.lines
              : [
                  {
                    lineNumber: 1,
                    label: marketplace.query,
                    query: marketplace.query,
                    catalogPrice: marketplace.catalogPrice,
                    catalogProductName: marketplace.catalogProductName,
                    amazon: marketplace.amazon,
                    flipkart: marketplace.flipkart,
                    indiamart: marketplace.indiamart,
                  },
                ]
            ).map((line) => (
              <div key={`${line.lineNumber}-${line.query}`} className="space-y-2">
                <p className="text-xs text-mid-green">
                  Line {line.lineNumber}:{" "}
                  <span className="font-medium text-dark-primary">{line.label}</span>
                </p>
                <MarketplaceComparisonGrid
                  marketplace={{
                    ...marketplace,
                    query: line.query,
                    catalogPrice: line.catalogPrice,
                    catalogProductName: line.catalogProductName,
                    amazon: line.amazon,
                    flipkart: line.flipkart,
                    indiamart: line.indiamart,
                  }}
                  query={line.query}
                  vendorMatches={vendorMatches.slice(0, MARKETPLACE_ROW_COUNT)}
                />
              </div>
            ))}
              </>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-mid-green">
            Click Refresh prices to search Amazon, Flipkart, and IndiaMART.
          </p>
        )}
      </section>

      {customerDetailsOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-details-title"
          {...dialogBackdropDismissProps(() => setCustomerDetailsOpen(false))}
        >
          <div
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="customer-details-title" className="text-lg font-semibold">
                Customer details
              </h2>
              <button type="button" onClick={() => setCustomerDetailsOpen(false)}>
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-mid-green">Name</dt>
                <dd>{rfq.customerName || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-mid-green">Company</dt>
                <dd>{rfq.customerCompany || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-mid-green">Email</dt>
                <dd>{rfq.customerEmail || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-mid-green">Phone</dt>
                <dd>{rfq.customerPhone || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-mid-green">Status</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge status={rfq.status} />
                  <select
                    value={rfq.status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="rounded border border-light-green/40 bg-background px-2 py-1 text-xs"
                  >
                    {["NEW", "NEEDS_REVIEW", "PARSED", "QUOTED", "CLOSED"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}

      {requestedProductsOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="requested-products-title"
          {...dialogBackdropDismissProps(() => setRequestedProductsOpen(false))}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-light-green/25 bg-background shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-light-green/20 px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="requested-products-title"
                  className="text-lg font-semibold tracking-tight text-dark-primary"
                >
                  Requested products
                </h2>
                <p className="mt-1 text-xs text-mid-green">
                  {rfqRequestedProductsModalSubtitle(requestedProductsModalCopyInput)}
                </p>
                <form
                  className="mt-3 flex flex-col gap-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const input = event.currentTarget.elements.namedItem("missing");
                    const value = input instanceof HTMLInputElement ? input.value : "";
                    if (addMissingItem(value) && input instanceof HTMLInputElement) {
                      input.value = "";
                    }
                  }}
                >
                  <div className="flex gap-2">
                    <input
                      name="missing"
                      placeholder="Product the email asked for but parsing missed"
                      aria-label="Add missing requested product"
                      aria-invalid={missingItemError ? true : undefined}
                      maxLength={300}
                      onChange={() => {
                        if (missingItemError) setMissingItemError("");
                      }}
                      className="h-8 min-w-0 flex-1 rounded-full border border-light-green/40 bg-white px-3 text-xs outline-none focus:border-mid-green"
                    />
                    <button
                      type="submit"
                      className="h-8 shrink-0 rounded-full bg-mid-green px-3 text-[11px] font-medium text-background"
                    >
                      Add missing item
                    </button>
                  </div>
                  {missingItemError ? (
                    <p className="text-[11px] text-red-700" role="alert">
                      {missingItemError}
                    </p>
                  ) : null}
                </form>
              </div>
              <button
                type="button"
                onClick={() => setRequestedProductsOpen(false)}
                className="rounded-lg p-1.5 text-mid-green hover:bg-dark-secondary/8 hover:text-dark-primary"
                aria-label="Close" title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-4">
              {parsedRequirements.length === 0 ? (
                <p className="px-1 py-8 text-center text-sm text-mid-green">
                  {rfqRequestedProductsModalEmptyBody(requestedProductsModalCopyInput)}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-light-green/20">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-dark-secondary/5 text-mid-green">
                      <tr>
                        <th className="w-12 px-3 py-2.5 font-medium">#</th>
                        <th className="px-3 py-2.5 font-medium">Product</th>
                        <th className="px-3 py-2.5 font-medium text-right">Qty</th>
                        <th className="px-3 py-2.5 font-medium">Unit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedRequirements.map((req, i) => (
                        <tr
                          key={req.lineNumber}
                          className={i % 2 === 1 ? "bg-light-green/10" : undefined}
                        >
                          <td className="px-3 py-2.5 font-medium text-mid-green">
                            {req.lineNumber}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-dark-primary">
                              {req.description}
                            </div>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-mid-green">
                              {req.brand ? <span>Brand: {req.brand}</span> : null}
                              {req.category ? <span>{req.category}</span> : null}
                              {req.model ? <span>Model: {req.model}</span> : null}
                              {req.code ? <span>Code: {req.code}</span> : null}
                            </div>
                            {req.extraNotes ? (
                              <p className="mt-1 text-xs text-dark-primary/70">
                                {req.extraNotes}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {req.quantity}
                          </td>
                          <td className="px-3 py-2.5">{req.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {aiParseDetailsOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-parse-details-title"
          {...dialogBackdropDismissProps(() => setAiParseDetailsOpen(false))}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="ai-parse-details-title" className="text-lg font-semibold">
                AI parse details
              </h2>
              <button type="button" onClick={() => setAiParseDetailsOpen(false)}>
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs text-mid-green">Category</p>
                <p className="font-medium">{rfq.parsedCategory || "Not parsed yet"}</p>
              </div>
              <div>
                <p className="text-xs text-mid-green">Confidence</p>
                <p className="font-medium">
                  {rfq.parseConfidence != null
                    ? `${Math.round(rfq.parseConfidence * 100)}%`
                    : "—"}
                </p>
              </div>
              {meta.language ? (
                <div>
                  <p className="text-xs text-mid-green">Language</p>
                  <p>{meta.language}</p>
                </div>
              ) : null}
              {aiParseSummary ? (
                <div className="sm:col-span-2">
                  <p className="text-xs text-mid-green">Summary</p>
                  <p>{aiParseSummary}</p>
                </div>
              ) : null}
            </div>
            {parsedRequirements.length > 0 ? (
              <div className="mt-4 overflow-x-auto rounded-lg">
                <table className="w-full text-left text-sm">
                  <thead className="bg-dark-secondary/5 text-mid-green">
                    <tr>
                      <th className="w-10 px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Product</th>
                      <th className="px-3 py-2 font-medium">Category</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium">Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRequirements.map((req, i) => (
                      <tr key={req.lineNumber} className={i % 2 === 1 ? "bg-light-green/10" : undefined}>
                        <td className="px-3 py-2">{req.lineNumber}</td>
                        <td className="px-3 py-2">{req.description}</td>
                        <td className="px-3 py-2 text-mid-green">
                          {req.category || "—"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{req.quantity}</td>
                        <td className="px-3 py-2">{req.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {Object.keys(specsForDisplay).length > 0 ? (
              <pre className="mt-4 overflow-x-auto rounded-lg bg-background/80 p-3 text-xs">
                {JSON.stringify(specsForDisplay, null, 2)}
              </pre>
            ) : parsedRequirements.length === 0 ? (
              <p className="mt-4 text-sm text-mid-green">No extracted specs yet.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {threadOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="thread-title"
          {...dialogBackdropDismissProps(() => setThreadOpen(false))}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="thread-title" className="text-lg font-semibold">
                Thread
                {(rfq.messages ?? []).length > 0 ? (
                  <span className="ml-2 text-sm font-normal text-mid-green">
                    ({(rfq.messages ?? []).length} message
                    {(rfq.messages ?? []).length === 1 ? "" : "s"})
                  </span>
                ) : null}
              </h2>
              <button type="button" onClick={() => setThreadOpen(false)}>
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <ul className="mt-4 space-y-3">
              {(rfq.messages ?? []).length === 0 ? (
                <li className="text-sm text-mid-green">No messages yet.</li>
              ) : (
                (rfq.messages ?? []).map((m) => (
                  <li
                    key={m.id}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      m.direction === "IN" ? "bg-light-green/15" : "bg-mid-green/10"
                    }`}
                  >
                    <div className="mb-1 flex justify-between text-xs text-mid-green">
                      <span>
                        {m.direction} · {m.channel.replace("_", " ")}
                      </span>
                      <span>{format(new Date(m.createdAt), "dd MMM HH:mm")}</span>
                    </div>
                    <EmailBodyText
                      className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-dark-primary"
                      body={m.body}
                    />
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      ) : null}

      {linkedQuotesOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="linked-quotes-title"
          {...dialogBackdropDismissProps(() => setLinkedQuotesOpen(false))}
        >
          <div
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="linked-quotes-title" className="text-lg font-semibold">
                Linked quotes
              </h2>
              <button type="button" onClick={() => setLinkedQuotesOpen(false)}>
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            {(rfq.quotes ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-mid-green">No linked quotes yet.</p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {(rfq.quotes ?? []).map((q) => {
                  const total = rfqLinkedQuoteGrandTotalNumber(q.grandTotal);
                  const dateIso = rfqLinkedQuoteDisplayDate(q);
                  return (
                    <li
                      key={q.id}
                      className="flex items-start justify-between gap-3 rounded-lg bg-light-green/10 px-3 py-2"
                    >
                      <Link
                        href={`/quotes/${q.id}`}
                        className="min-w-0 font-medium text-mid-green hover:underline"
                        onClick={() => setLinkedQuotesOpen(false)}
                      >
                        <span className="block">{q.quoteNumber}</span>
                        <span className="mt-0.5 block text-xs font-normal tabular-nums text-mid-green">
                          {total != null ? <Money value={total} /> : "—"}
                          {dateIso ? (
                            <>
                              {" · "}
                              {format(new Date(dateIso), "dd MMM yyyy")}
                            </>
                          ) : null}
                        </span>
                      </Link>
                      <StatusBadge status={q.status} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {rawMessageOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="raw-message-title"
          {...dialogBackdropDismissProps(() => setRawMessageOpen(false))}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="raw-message-title" className="text-lg font-semibold">
                Raw message
              </h2>
              <button type="button" onClick={() => setRawMessageOpen(false)}>
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            {rfq.subject ? (
              <p className="mt-4 text-sm font-medium">{rfq.subject}</p>
            ) : null}
            <EmailBodyText
              className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-dark-primary"
              body={rfq.rawText || "No message content."}
            />
          </div>
        </div>
      ) : null}

      {catalogDraft ? (
        <AddCatalogProductDialog
          requirement={catalogDraft.requirement}
          mode={catalogDraft.mode}
          onClose={() => setCatalogDraft(null)}
          onCreated={(product) => {
            selectProductForLine(catalogDraft.lineNumber, product);
            setCatalogDraft(null);
            setExpandedSearchLine(null);
          }}
        />
      ) : null}
    </div>
  );
}
