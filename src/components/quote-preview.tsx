"use client";

import { useMemo, type ReactNode } from "react";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import { quoteDocumentLineResults, type QuoteCalcResult } from "@/lib/tax";
import { amountInWords } from "@/lib/accounting/money";
import {
  QUOTE_CLOSING,
  QUOTE_LETTERHEAD_SRC,
  QUOTE_STAMP_SRC,
  formatQuoteAmount,
  resolveQuoteDocumentDisplayDate,
  formatQuoteHsn,
  formatQuoteQty,
  formatQuoteRateLabel,
  quoteLineDetails,
  quoteBankDetailsLines,
  collapseDuplicateContactPipeSegments,
  formatQuoteContactFooterLine1,
  quoteContactFooterLines,
  quoteIntro,
  quoteSellerHeader,
  quoteSignatoryName,
  quoteShowHsn,
  quoteShowUnit,
  quoteTableColCount,
  quoteWordsColSpan,
} from "@/lib/quote-format";
import { visibleQuoteTerms } from "@/lib/quote-commercial";
import { resolveQuoteBuyerDisplay } from "@/lib/quote-buyer-address";
import { preTaxUnitPrice } from "@/lib/quote-discount";
import { formatQuoteTaxAnalysis } from "@/lib/quote-tax-analysis";
import {
  buildQuotePreviewTableLines,
  formatQuotePreviewPageLabel,
  formatQuotePreviewPageLabelAt,
  formatTotalsQuantity,
  isQuoteFreightDisplayLine,
  planQuotePreviewPagination,
  quotePreviewLineTaxAndAmount,
  quotePreviewTableTotalTax,
  type QuotePreviewDisplayLine,
} from "@/lib/quote-preview-display";
import { formatWarrantyLabel } from "@/lib/quote-warranty";
import {
  BUYER_GSTIN_MATCHES_SELLER_MESSAGE,
  isBuyerGstinSameAsSeller,
} from "@/lib/quote-buyer-gstin";
import { zeroPricedQuotePreviewWarningMessage } from "@/lib/quote-zero-price";
import { Minus, X } from "lucide-react";

export type QuotePreviewCompany = {
  name: string;
  address: string;
  gstin: string;
  email: string;
  phone: string;
  mobile?: string;
  website?: string;
  signatory?: string;
  tagline?: string;
  services?: string;
  logoUrl?: string;
  paymentTerms?: string;
  bankName?: string;
  bankBranch?: string;
  bankIfsc?: string;
  bankAccount?: string;
  bankAccountType?: string;
  /** GST location of supplier — used by Auto IGST/CGST. */
  sellerState?: string;
  sellerStateCode?: string;
};

export type QuotePreviewLine = {
  key: string;
  description: string;
  aliasName?: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discountPercent?: number;
  taxInclusive?: boolean;
  warrantyQty?: number;
  warrantyUnit?: string;
  warrantyService?: string;
  taxRate: number;
  hsnCode?: string | null;
};

export type PreviewSection = "buyer" | "details" | "intro" | "terms";

type Props = {
  quoteNumber?: string;
  quoteDate?: string;
  /** Fallback when quote date field is empty — keeps preview aligned with PDF (issuedAt). */
  issuedAtIso?: string | null;
  introText?: string;
  termsText?: string;
  closingText?: string;
  company: QuotePreviewCompany;
  buyer: {
    name: string;
    company: string;
    email: string;
    phone: string;
    state: string;
    address: string;
    gstin: string;
  };
  withGst: boolean;
  showHsn?: boolean;
  onRemoveHsn?: () => void;
  showUnit?: boolean;
  onRemoveUnit?: () => void;
  otherTaxLabel: string;
  lineItems: QuotePreviewLine[];
  calc: QuoteCalcResult;
  discountPercent?: number;
  open: boolean;
  onClose: () => void;
  /** When true, Escape and backdrop dismiss are disabled (e.g. while saving). */
  dismissDisabled?: boolean;
  sidebar?: ReactNode;
  activeSection?: PreviewSection | null;
  onSelectSection?: (section: PreviewSection) => void;
};

function EditableBlock({
  section,
  activeSection,
  onSelectSection,
  label,
  className,
  children,
  "data-testid": dataTestId,
}: {
  section: PreviewSection;
  activeSection?: PreviewSection | null;
  onSelectSection?: (section: PreviewSection) => void;
  label: string;
  className?: string;
  children: ReactNode;
  "data-testid"?: string;
}) {
  if (!onSelectSection) {
    return (
      <div className={className} data-testid={dataTestId}>
        {children}
      </div>
    );
  }
  const active = activeSection === section;
  return (
    <button
      type="button"
      onClick={() => onSelectSection(section)}
      title={`Edit ${label}`}
      data-testid={dataTestId}
      className={`rounded-md text-left transition ${
        active
          ? "bg-mid-green/5 ring-2 ring-mid-green/45"
          : "hover:bg-slate-50 hover:ring-1 hover:ring-mid-green/30"
      } ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

function displayName(line: QuotePreviewLine) {
  return line.aliasName?.trim() || line.description.trim();
}

export function QuotePreviewModal({
  quoteNumber,
  quoteDate,
  issuedAtIso,
  introText,
  termsText,
  closingText,
  company,
  buyer,
  withGst,
  showHsn,
  onRemoveHsn,
  showUnit,
  onRemoveUnit,
  otherTaxLabel,
  lineItems,
  calc,
  discountPercent,
  open,
  onClose,
  dismissDisabled = false,
  sidebar,
  activeSection,
  onSelectSection,
}: Props) {
  const dismiss = dismissDisabled ? () => {} : onClose;
  useDismissOnEscape(open && !dismissDisabled, onClose);

  const displayTerms = visibleQuoteTerms(termsText);
  const displayClosing = closingText?.trim() || QUOTE_CLOSING;
  const lineCalcInput = useMemo(
    () => ({
      lines: lineItems.map((line) => ({
        qty: line.qty,
        unitPrice: line.unitPrice,
        taxRate: line.taxRate,
        discountPercent: line.discountPercent ?? 0,
        taxInclusive: line.taxInclusive,
      })),
      withGst,
      buyerState: buyer.state,
      buyerGstin: buyer.gstin,
      sellerState: company.sellerState || company.sellerStateCode || "",
      deliveryCharge: calc.deliveryCharge,
      discountPercent: discountPercent ?? 0,
      discountAmount: calc.discountAmount,
    }),
    [
      lineItems,
      withGst,
      buyer.state,
      buyer.gstin,
      company.sellerState,
      company.sellerStateCode,
      calc.deliveryCharge,
      calc.discountAmount,
      discountPercent,
    ]
  );
  const documentLines = useMemo(
    () => quoteDocumentLineResults(lineCalcInput),
    [lineCalcInput]
  );
  const displayLines = buildQuotePreviewTableLines(lineItems, calc, withGst);
  const previewPagination = planQuotePreviewPagination({
    tableLineCount: displayLines.length,
    termsText: displayTerms,
    closingText: displayClosing,
  });
  const previewPageCount = previewPagination.pageCount;
  const previewSplitsPages = previewPageCount > 1;
  const firstPageTableRowCount = previewPagination.firstPageTableRowCount;
  const totalsOnFirstPage = previewPagination.totalsOnFirstPage;
  const termsOnFirstPage = previewPagination.termsOnFirstPage;
  const closingOnFirstPage = previewPagination.closingOnFirstPage;
  const tableLinesPage1 = previewSplitsPages
    ? displayLines.slice(0, firstPageTableRowCount)
    : displayLines;
  const tableLinesPage2 = previewSplitsPages
    ? displayLines.slice(firstPageTableRowCount)
    : [];

  if (!open) return null;

  const buyerTitle = buyer.company || buyer.name || "Buyer name";
  const displayDate = resolveQuoteDocumentDisplayDate({
    quoteDateYmd: quoteDate,
    issuedAt: issuedAtIso,
  });
  const displayIntro = introText?.trim() || quoteIntro(company.name);
  const zeroPricePreviewWarning =
    zeroPricedQuotePreviewWarningMessage(displayLines);
  const includeUnit = quoteShowUnit(showUnit);
  const totalQtyLabel = formatTotalsQuantity(displayLines, includeUnit);
  const totalTax = quotePreviewTableTotalTax(calc, withGst);
  const signatory = quoteSignatoryName(company.signatory);
  const signPhone = (company.mobile || company.phone || "").replace(/^\+91\s*/, "").trim();
  const bankLines = quoteBankDetailsLines(company);
  const contactLines = quoteContactFooterLines(company);
  const contactFooterLine1 = formatQuoteContactFooterLine1(company);
  const words = amountInWords(calc.grandTotal, "").replace(/\s+/g, " ").trim();
  const taxAnalysis = formatQuoteTaxAnalysis({
    calc,
    withGst,
    lines: displayLines.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      discountPercent: line.discountPercent,
      taxInclusive: line.taxInclusive,
    })),
    discountPercent,
    otherTaxAmount: calc.otherTaxAmount,
    otherTaxLabel,
  });
  const { buyerAddress: buyerAddressDisplay, buyerContact } = resolveQuoteBuyerDisplay({
    buyerAddress: buyer.address,
    buyerState: buyer.state,
    buyerPhone: buyer.phone,
    buyerGstin: buyer.gstin,
  });
  const seller = quoteSellerHeader(company);
  const includeHsn = quoteShowHsn(showHsn);
  const tableCols = quoteTableColCount(withGst, includeHsn);
  const wordsCols = quoteWordsColSpan(withGst, includeHsn);

  return (
    <div
      className="fixed inset-x-0 bottom-0 top-0 z-[80] flex items-center justify-center bg-dark-primary/45 px-3 py-4 sm:px-6"
      {...dialogBackdropDismissProps(dismiss)}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[90rem] flex-col items-stretch gap-3 lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {sidebar ? (
          <aside className="flex max-h-[42vh] w-full shrink-0 flex-col overflow-hidden rounded-xl bg-background shadow-xl lg:max-h-none lg:h-full lg:w-[22rem] lg:self-stretch">
            {sidebar}
          </aside>
        ) : null}
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quote-preview-title"
          className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <h2 id="quote-preview-title" className="text-sm font-medium text-slate-800">
              Quote preview
            </h2>
            <p className="text-[11px] text-slate-500">
              Click buyer, date / ref no, intro, or terms to edit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-slate-200"
            aria-label="Close preview"
          >
            <X className="h-5 w-5 text-slate-700" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white text-[12px] leading-relaxed text-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={QUOTE_LETTERHEAD_SRC}
            alt="Company letterhead"
            className="mb-3 w-full h-auto"
          />

          <div className="flex flex-1 flex-col pb-10 pl-9 pr-5 sm:pl-14 sm:pr-7">
          {seller.name || seller.gstin ? (
            <div
              className="mb-3 flex gap-3 border-b border-slate-200 pb-3"
              data-testid="quote-seller-header"
            >
              {seller.logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={seller.logoSrc}
                  alt=""
                  className="h-12 w-auto max-w-[7rem] object-contain"
                />
              ) : null}
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 text-[12px] leading-relaxed text-black">
                {seller.name ? (
                  <p className="text-[14px] font-bold text-dark-primary">{seller.name}</p>
                ) : null}
                {seller.gstin ? (
                  <p className="font-bold">GSTIN: {seller.gstin}</p>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-3">
            <EditableBlock
              section="buyer"
              activeSection={activeSection}
              onSelectSection={onSelectSection}
              label="buyer details"
              className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] px-1.5 py-1"
              data-testid="quote-preview-buyer-block"
            >
              <p className="min-w-0 break-words [overflow-wrap:anywhere]">To,</p>
              <p className="min-w-0 break-words font-bold text-[#0000FF] [overflow-wrap:anywhere]">
                {buyerTitle}
              </p>
              {buyer.name && buyer.company && buyer.name !== buyer.company ? (
                <p className="min-w-0 break-words text-[#0000FF] [overflow-wrap:anywhere]">
                  {buyer.name}
                </p>
              ) : null}
              {buyerAddressDisplay ? (
                <p className="min-w-0 whitespace-pre-line break-words text-[#0000FF] [overflow-wrap:anywhere]">
                  {buyerAddressDisplay}
                </p>
              ) : (
                <p className="italic text-slate-400">Add buyer details…</p>
              )}
              {buyerContact.lead ? (
                <p className="min-w-0 break-words text-[#0000FF] [overflow-wrap:anywhere]">
                  {buyerContact.lead}
                </p>
              ) : null}
              {buyerContact.gstin ? (
                <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                  <p className="font-bold text-[#0000FF]">
                    Buyer GSTIN: {buyerContact.gstin}
                  </p>
                  {isBuyerGstinSameAsSeller(buyer.gstin, company.gstin) ? (
                    <p className="mt-1 text-xs font-medium text-amber-700 print:hidden">
                      {BUYER_GSTIN_MATCHES_SELLER_MESSAGE}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {buyer.email ? (
                <p className="min-w-0 break-words text-[#0000FF] [overflow-wrap:anywhere]">
                  Email: {buyer.email}
                </p>
              ) : null}
            </EditableBlock>
            <p className="shrink-0 px-1 pt-1 text-center text-[15px] font-bold leading-5 underline">
              Quotation
            </p>
            <EditableBlock
              section="details"
              activeSection={activeSection}
              onSelectSection={onSelectSection}
              label="date and ref no"
              className="mt-2 w-[13rem] shrink-0 justify-self-end px-1.5 py-1 text-left leading-6"
            >
              <div className="grid grid-cols-[4.75rem_1fr] gap-x-2 gap-y-2">
                <span>Ref No:</span>
                <span>{quoteNumber || "DRAFT"}</span>
                <span>Date:</span>
                <span>{displayDate}</span>
              </div>
            </EditableBlock>
          </div>

          <p className="mt-3 font-bold underline">Subject: Quotation</p>
          <p className="mt-2">Dear Sir,</p>
          <EditableBlock
            section="intro"
            activeSection={activeSection}
            onSelectSection={onSelectSection}
            label="intro message"
            className="mt-2 w-full px-1.5 py-1"
          >
            <p className="whitespace-pre-line">{displayIntro}</p>
          </EditableBlock>

          {zeroPricePreviewWarning ? (
            <p className="mt-3 text-xs font-medium text-amber-700 print:hidden">
              {zeroPricePreviewWarning}
            </p>
          ) : null}

          {(() => {
            const tableHead = (
              <tr className="bg-yellow-300">
                <th className="border border-black px-1.5 py-1 text-center text-[11px] font-bold">
                  SN
                </th>
                <th className="w-[38%] border border-black px-1.5 py-1 text-[11px] font-bold">
                  Description of Goods
                </th>
                {includeHsn ? (
                  <th className="border border-black px-1.5 py-1 text-center text-[11px] font-bold">
                    <span className="inline-flex items-center justify-center gap-1">
                      HSN
                      {onRemoveHsn ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveHsn();
                          }}
                          className="inline-flex h-4 w-4 items-center justify-center rounded border border-black/50 bg-white text-black hover:bg-red-50"
                          title="Remove HSN column"
                          aria-label="Remove HSN column"
                        >
                          <Minus className="h-3 w-3" strokeWidth={2.5} />
                        </button>
                      ) : null}
                    </span>
                  </th>
                ) : null}
                <th className="border border-black px-1.5 py-1 text-center text-[11px] font-bold">
                  <span className="inline-flex items-center justify-center gap-1">
                    Qty
                    {includeUnit && onRemoveUnit ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveUnit();
                        }}
                        className="inline-flex h-4 w-4 items-center justify-center rounded border border-black/50 bg-white text-black hover:bg-red-50"
                        title="Remove units from quotation"
                        aria-label="Remove units from quotation"
                      >
                        <Minus className="h-3 w-3" strokeWidth={2.5} />
                      </button>
                    ) : null}
                  </span>
                </th>
                <th className="border border-black px-1.5 py-1 text-right text-[11px] font-bold">
                  Unit Rate
                </th>
                {withGst ? (
                  <>
                    <th className="border border-black px-1.5 py-1 text-center text-[11px] font-bold">
                      GST
                    </th>
                    <th className="border border-black px-1.5 py-1 text-right text-[11px] font-bold">
                      Tax
                    </th>
                  </>
                ) : null}
                <th className="border border-black px-1.5 py-1 text-right text-[11px] font-bold leading-tight">
                  Amount
                  {withGst ? (
                    <span className="mt-0.5 block text-[9px] font-semibold normal-case">
                      incl. GST
                    </span>
                  ) : null}
                </th>
              </tr>
            );

            const renderLineRows = (
              lines: QuotePreviewDisplayLine[],
              lineNumberOffset: number
            ) =>
              lines.map((line, localIndex) => {
                const rowIndex = lineNumberOffset + localIndex;
                const productIndex = displayLines
                  .slice(0, rowIndex)
                  .filter((row) => !isQuoteFreightDisplayLine(row)).length;
                const { tax, amount } = quotePreviewLineTaxAndAmount(
                  line,
                  productIndex,
                  lineCalcInput,
                  documentLines,
                  calc.gstSplit
                );
                const name = displayName(line);
                const details = line.aliasName?.trim()
                  ? quoteLineDetails(line.aliasName, line.description)
                  : "";
                const warranty = formatWarrantyLabel(line);
                const detailBlock = [details, warranty ? `Warranty: ${warranty}` : ""]
                  .filter(Boolean)
                  .join("\n");
                const rate = formatQuoteRateLabel(
                  preTaxUnitPrice(line, withGst),
                  line.discountPercent
                );
                return (
                  <tr key={`${line.key}-${rowIndex}`}>
                    <td className="border border-black px-1.5 py-1.5 text-center align-top tabular-nums">
                      {rowIndex + 1}
                    </td>
                    <td className="min-w-0 border border-black px-1.5 py-1.5 align-top break-words [overflow-wrap:anywhere]">
                      {name ? (
                        <span className="font-bold break-words [overflow-wrap:anywhere]">
                          {name}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">Item…</span>
                      )}
                      {detailBlock ? (
                        <span className="mt-0.5 block whitespace-pre-line break-words text-[10px] font-normal text-black [overflow-wrap:anywhere]">
                          {detailBlock}
                        </span>
                      ) : null}
                    </td>
                    {includeHsn ? (
                      <td className="border border-black px-1.5 py-1.5 text-center align-top tabular-nums">
                        {formatQuoteHsn(line.hsnCode)}
                      </td>
                    ) : null}
                    <td className="border border-black px-1.5 py-1.5 text-center align-top tabular-nums">
                      {formatQuoteQty(line.qty, line.unit, includeUnit)}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-right align-top tabular-nums">
                      {rate.amount}
                      {rate.discountLabel ? (
                        <span className="mt-0.5 block text-[10px] font-normal">
                          {rate.discountLabel}
                        </span>
                      ) : null}
                    </td>
                    {withGst ? (
                      <>
                        <td className="border border-black px-1.5 py-1.5 text-center align-top tabular-nums">
                          {line.taxRate}%
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-right align-top tabular-nums">
                          {formatQuoteAmount(tax)}
                        </td>
                      </>
                    ) : null}
                    <td className="border border-black px-1.5 py-1.5 text-right align-top font-bold tabular-nums">
                      {formatQuoteAmount(amount)}
                      {withGst ? (
                        <span className="mt-0.5 block text-[9px] font-normal">incl. GST</span>
                      ) : null}
                    </td>
                  </tr>
                );
              });

            const totalsRows = (
              <>
                <tr className="font-bold">
                  <td className="border border-black px-1.5 py-1.5" />
                  <td className="border border-black px-1.5 py-1.5" />
                  {includeHsn ? (
                    <td className="border border-black px-1.5 py-1.5" />
                  ) : null}
                  <td className="border border-black px-1.5 py-1.5 text-center text-[10px] tabular-nums leading-tight">
                    {totalQtyLabel}
                  </td>
                  {withGst ? (
                    <>
                      <td className="border border-black px-1.5 py-1.5" />
                      <td className="border border-black px-1.5 py-1.5 text-center">Total</td>
                      <td className="border border-black px-1.5 py-1.5 text-right tabular-nums">
                        {formatQuoteAmount(totalTax)}
                      </td>
                    </>
                  ) : (
                    <td className="border border-black px-1.5 py-1.5 text-right">Total</td>
                  )}
                  <td className="border border-black px-1.5 py-1.5 text-right tabular-nums">
                    {formatQuoteAmount(calc.grandTotal)}
                  </td>
                </tr>
                <tr>
                  <td
                    colSpan={wordsCols}
                    className="border border-black px-1.5 py-1.5 text-[13px] font-bold"
                  >
                    Amount in Words: {words}
                  </td>
                  <td
                    colSpan={withGst ? 2 : 1}
                    className="border border-black px-1.5 py-1.5 text-center font-bold"
                  >
                    {withGst ? "Grand total incl. GST" : "Grand total"}
                  </td>
                  <td className="border border-black px-1.5 py-1.5 text-right font-bold tabular-nums">
                    {formatQuoteAmount(calc.grandTotal)}
                  </td>
                </tr>
                <tr>
                  <td
                    colSpan={tableCols}
                    className="border border-black px-1.5 py-1.5 text-[13px]"
                  >
                    {taxAnalysis}
                  </td>
                </tr>
              </>
            );

            const termsBlock = displayTerms ? (
              <EditableBlock
                section="terms"
                activeSection={activeSection}
                onSelectSection={onSelectSection}
                label="terms and conditions"
                className="mt-4 w-full px-1.5 py-1"
              >
                <p className="text-[14px] font-bold underline">Terms & Conditions:</p>
                <p className="whitespace-pre-line text-[13px]">{displayTerms}</p>
              </EditableBlock>
            ) : null;

            const closingBlock = (
              <EditableBlock
                section="terms"
                activeSection={activeSection}
                onSelectSection={onSelectSection}
                label="closing text"
                className={`w-full px-1.5 py-1 ${displayTerms ? "" : "mt-4"}`}
              >
                <p className="whitespace-pre-line text-[12px] leading-relaxed">
                  {displayClosing}
                </p>
              </EditableBlock>
            );

            const signatureBlock = (
              <>
                <p className="mt-4 font-bold">With thanks and best regards,</p>
                <p className="mt-1">Yours sincerely</p>
                <div className="mt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={QUOTE_STAMP_SRC}
                    alt="Company stamp"
                    className="h-14 w-16 object-contain"
                  />
                  <p className="mt-1">
                    {signatory}
                    {signPhone ? ` (${signPhone})` : ""}
                  </p>
                </div>
              </>
            );

            const documentFooter = (pageNumber: number) => (
              <div className="mt-auto border-t border-black py-2.5 pb-4 text-[11px] leading-snug">
                {pageNumber === previewPageCount ? (
                  <>
                    {bankLines.line1 ? (
                      <p className="text-center">{bankLines.line1}</p>
                    ) : null}
                    {bankLines.line2 ? (
                      <p className="text-center">{bankLines.line2}</p>
                    ) : null}
                    {contactFooterLine1 ? (
                      <p className="mt-1 text-center" data-testid="quote-preview-contact-line1">
                        {collapseDuplicateContactPipeSegments(contactFooterLine1)}
                      </p>
                    ) : null}
                    {contactLines.line2 ? (
                      <p className="text-center">{contactLines.line2}</p>
                    ) : null}
                  </>
                ) : null}
                <p className="mt-1 text-right text-[10px]">
                  {formatQuotePreviewPageLabelAt(pageNumber, previewPageCount)}
                </p>
              </div>
            );

            return (
              <>
                <div
                  className={`mt-4 overflow-x-auto ${previewSplitsPages ? "rounded border border-slate-200 shadow-sm" : ""}`}
                  data-testid="quote-preview-page-1"
                >
                  <table className="w-full table-fixed border-collapse border border-black text-left">
                    <thead>{tableHead}</thead>
                    <tbody>
                      {renderLineRows(tableLinesPage1, 0)}
                      {!previewSplitsPages || totalsOnFirstPage ? totalsRows : null}
                    </tbody>
                  </table>
                  {previewSplitsPages && closingOnFirstPage ? (
                    <>
                      {termsBlock}
                      {closingBlock}
                      {signatureBlock}
                    </>
                  ) : null}
                  {previewSplitsPages && !closingOnFirstPage && termsOnFirstPage ? (
                    termsBlock
                  ) : null}
                  {previewSplitsPages ? (
                    <div className="px-2 pb-2">{documentFooter(1)}</div>
                  ) : null}
                </div>

                {previewSplitsPages ? (
                  <>
                    <div
                      data-testid="quote-preview-page-break"
                      className="my-6 border-y-2 border-dashed border-slate-300 bg-slate-50 py-3 text-center text-[11px] font-medium text-slate-600"
                      role="separator"
                      aria-label="Page break before page 2"
                    >
                      Page break — continued below (page 2)
                    </div>

                    <div
                      className="overflow-x-auto rounded border border-slate-200 bg-white shadow-sm"
                      data-testid="quote-preview-page-2"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={QUOTE_LETTERHEAD_SRC}
                        alt=""
                        className="mb-3 w-full h-auto"
                        aria-hidden
                      />
                      <div className="px-4 pb-4 sm:px-8">
                        {tableLinesPage2.length > 0 || !totalsOnFirstPage ? (
                          <table className="w-full table-fixed border-collapse border border-black text-left">
                            <thead>{tableHead}</thead>
                            <tbody>
                              {renderLineRows(tableLinesPage2, firstPageTableRowCount)}
                              {!totalsOnFirstPage ? totalsRows : null}
                            </tbody>
                          </table>
                        ) : null}
                        {!closingOnFirstPage ? (
                          <>
                            {!termsOnFirstPage ? termsBlock : null}
                            {closingBlock}
                            {signatureBlock}
                          </>
                        ) : null}
                        {documentFooter(previewPageCount)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {termsBlock}
                    {closingBlock}
                    {signatureBlock}
                  </>
                )}
              </>
            );
          })()}

          </div>

          {!previewSplitsPages ? (
            <div className="mt-auto border-t border-black py-2.5 pb-8 pl-9 pr-5 text-[11px] leading-snug sm:pl-14 sm:pr-7">
              {bankLines.line1 ? (
                <p className="text-center">{bankLines.line1}</p>
              ) : null}
              {bankLines.line2 ? (
                <p className="text-center">{bankLines.line2}</p>
              ) : null}
              {contactFooterLine1 ? (
                <p className="mt-1 text-center" data-testid="quote-preview-contact-line1">
                  {collapseDuplicateContactPipeSegments(contactFooterLine1)}
                </p>
              ) : null}
              {contactLines.line2 ? (
                <p className="text-center">{contactLines.line2}</p>
              ) : null}
              <p className="mt-1 text-right text-[10px]">
                {formatQuotePreviewPageLabel(previewPageCount)}
              </p>
            </div>
          ) : null}
        </div>
        </div>
      </div>
    </div>
  );
}
