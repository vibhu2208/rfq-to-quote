import type { Quote, QuoteLineItem, Product } from "@prisma/client";
import { getCompanyConfig } from "@/lib/company";
import { round2 } from "@/lib/accounting/money";
import { decimalToNumber } from "@/lib/quotes";
import { assertBuyerReadyForExport } from "@/lib/quote-buyer-required";
import { calculateDocumentTotals } from "@/lib/accounting/tax-engine";
import { getStateCode } from "@/lib/accounting/states";
import { effectiveUnitPrice } from "@/lib/quote-discount";
import { quoteDocumentLineResults } from "@/lib/tax";
import { formatWarrantyLabel } from "@/lib/quote-warranty";
import { renderQuotePdf } from "@/lib/pdf/quote-document";
import {
  formatQuoteInstant,
  quoteIntro,
  QUOTE_CLOSING,
  resolveQuoteDocumentDisplayDate,
} from "@/lib/quote-format";
import { visibleQuoteTerms } from "@/lib/quote-commercial";
import { sanitizeFileName } from "@/lib/quote-attachments";
import {
  QUOTE_FREIGHT_ROW_DESCRIPTION,
  freightTaxRateFromLines,
} from "@/lib/quote-preview-display";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import { pdfStoredQuoteLineDescription } from "@/lib/quote-line-catalog-bind";

type QuoteForPdf = Quote & {
  rfq?: { productSelections: unknown } | null;
  lineItems: Array<
    QuoteLineItem & {
      product?: Pick<Product, "code" | "hsnCode" | "name" | "description"> | null;
    }
  >;
};

export type BuildQuotePdfOptions = {
  /** List/modal preview — skip buyer send-readiness gate; download/print/send keep the gate. */
  preview?: boolean;
};

/** Build the quote PDF buffer from a loaded Quote + line items. */
export async function buildQuotePdfBuffer(
  quote: QuoteForPdf,
  options?: BuildQuotePdfOptions
): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  assertBuyerReadyForExport(quote, { skipGate: options?.preview });

  const company = getCompanyConfig();
  const withGst = quote.withGst;

  const buffer = await renderQuotePdf({
    quoteNumber: quote.quoteNumber,
    createdAt: resolveQuoteDocumentDisplayDate({
      issuedAt: quote.issuedAt ?? quote.createdAt,
    }),
    introText: quote.introText?.trim() || quoteIntro(company.name),
    termsText: visibleQuoteTerms(quote.termsText),
    closingText: quote.closingText?.trim() || QUOTE_CLOSING,
    status: quote.status,
    withGst,
    showHsn: quote.showHsn !== false,
    showUnit: quote.showUnit !== false,
    buyerName: quote.buyerName,
    buyerCompany: quote.buyerCompany,
    buyerEmail: quote.buyerEmail,
    buyerPhone: quote.buyerPhone,
    buyerState: quote.buyerState,
    buyerAddress: quote.buyerAddress,
    buyerGstin: quote.buyerGstin || undefined,
    paymentTerms: company.paymentTerms,
    subtotal: decimalToNumber(quote.subtotal),
    discountAmount: decimalToNumber(quote.discountAmount),
    discountPercent: decimalToNumber(quote.discountPercent),
    gstAmount: decimalToNumber(quote.gstAmount),
    cgstAmount: decimalToNumber(quote.cgstAmount),
    sgstAmount: decimalToNumber(quote.sgstAmount),
    igstAmount: decimalToNumber(quote.igstAmount),
    otherTaxAmount: decimalToNumber(quote.otherTaxAmount),
    otherTaxLabel: quote.otherTaxLabel,
    deliveryCharge: decimalToNumber(quote.deliveryCharge),
    grandTotal: decimalToNumber(quote.grandTotal),
    company: {
      name: company.name,
      tagline: company.tagline,
      services: company.services,
      address: company.address,
      gstin: company.gstin,
      email: company.email,
      phone: company.phone,
      mobile: company.mobile,
      website: company.website,
      signatory: company.signatory,
      bankName: company.bankName,
      bankBranch: company.bankBranch,
      bankIfsc: company.bankIfsc,
      bankAccount: company.bankAccount,
      bankAccountType: company.bankAccountType,
      logoUrl: company.logoUrl,
    },
    lineItems: (() => {
      const filtered = filterPlaceholderQuoteLines(quote.lineItems);
      const pricedLines = filtered.map((li) => {
        const qty = decimalToNumber(li.qty);
        const listPrice = decimalToNumber(li.unitPrice);
        const discountPercent = decimalToNumber(li.discountPercent);
        const taxRate = decimalToNumber(li.taxRate);
        const taxInclusive = withGst && li.taxInclusive;
        const unitPrice = effectiveUnitPrice(listPrice, discountPercent);
        return {
          qty,
          unitPrice,
          taxRate,
          listPrice,
          discountPercent,
          taxInclusive,
          li,
          ...(taxInclusive
            ? { inclusiveAmount: round2(qty * unitPrice) }
            : {}),
        };
      });
      const deliveryCharge = decimalToNumber(quote.deliveryCharge);
      const sellerCode = getStateCode(company.sellerState) || company.sellerStateCode;
      const buyerCode =
        getStateCode(quote.buyerState) || sellerCode;
      const docLines = quoteDocumentLineResults({
        lines: pricedLines.map((row) => ({
          qty: row.qty,
          unitPrice: row.listPrice,
          taxRate: row.taxRate,
          discountPercent: row.discountPercent,
          taxInclusive: row.taxInclusive,
        })),
        withGst,
        buyerState: quote.buyerState,
        buyerGstin: quote.buyerGstin,
        sellerState: company.sellerState,
        deliveryCharge,
        discountPercent: decimalToNumber(quote.discountPercent),
        discountAmount: decimalToNumber(quote.discountAmount),
        gstMode: quote.gstMode as "AUTO" | "CGST_SGST" | "IGST",
      });
      const documentTotals =
        withGst && deliveryCharge > 0
          ? calculateDocumentTotals({
              lines: pricedLines.map((row) => ({
                qty: row.qty,
                unitPrice: row.unitPrice,
                taxRate: row.taxRate,
                ...(row.taxInclusive ? { inclusiveAmount: row.inclusiveAmount } : {}),
              })),
              sellerStateCode: sellerCode,
              placeOfSupplyCode: buyerCode,
              withGst: true,
              headerDiscountAmount: decimalToNumber(quote.discountAmount),
              freightAmount: deliveryCharge,
              freightTaxable: true,
              freightTaxRate: freightTaxRateFromLines(
                pricedLines.map((row) => ({ taxRate: row.taxRate }))
              ),
              gstMode: quote.gstMode as "AUTO" | "CGST_SGST" | "IGST",
            })
          : null;
      const productTaxTotal = docLines.reduce((sum, line) => sum + line.taxAmount, 0);
      const freightTaxAmount =
        documentTotals != null
          ? round2(documentTotals.gstAmount - productTaxTotal)
          : 0;

      const rows = pricedLines.map((row, index) => {
      const { li } = row;
      const qty = row.qty;
      const listPrice = row.listPrice;
      const discountPercent = row.discountPercent;
      const taxRate = row.taxRate;
      const taxInclusive = row.taxInclusive;
      const doc = docLines[index];
      const taxable = doc?.taxableValue ?? row.qty * row.unitPrice;
      const taxAmount = doc?.taxAmount ?? 0;
      const amount = doc?.lineTotal ?? taxable;
      const aliasName = li.aliasName || "";
      const description = pdfStoredQuoteLineDescription({
        lineDescription: li.description,
        hydrate: {
          aliasName,
          productId: li.productId,
          customItem: li.customItem,
          rfqLineId: li.rfqLineId,
          rfqProductSelections: quote.rfq?.productSelections ?? null,
          product: li.product
            ? { name: li.product.name, description: li.product.description }
            : null,
        },
      });
      return {
        description,
        aliasName,
        qty,
        unit: li.unit,
        unitPrice: listPrice,
        discountPercent,
        taxRate,
        taxInclusive,
        lineTotal: taxable,
        taxAmount,
        amount,
        hsnCode: li.hsnCode?.trim() || li.product?.hsnCode || undefined,
        productCode: li.product?.code,
        warrantyLabel: formatWarrantyLabel({
          warrantyQty: li.warrantyQty,
          warrantyUnit: li.warrantyUnit,
          warrantyService: li.warrantyService,
        }),
      };
      });
      if (withGst && deliveryCharge > 0) {
        const freightRate = freightTaxRateFromLines(rows);
        rows.push({
          description: QUOTE_FREIGHT_ROW_DESCRIPTION,
          aliasName: "",
          qty: 1,
          unit: "lot",
          unitPrice: deliveryCharge,
          discountPercent: 0,
          taxRate: freightRate,
          taxInclusive: false,
          lineTotal: deliveryCharge,
          taxAmount: freightTaxAmount,
          amount: round2(deliveryCharge + freightTaxAmount),
          hsnCode: undefined,
          productCode: undefined,
          warrantyLabel: "",
        });
      }
      return rows;
    })(),
  });

  // Quote numbers like "Q/26-27/151" must not become nested paths on disk.
  const filename = sanitizeFileName(`${quote.quoteNumber || "quote"}.pdf`);
  return { buffer, filename: filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf` };
}
