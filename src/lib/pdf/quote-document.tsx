import React from "react";
import { preTaxUnitPrice } from "@/lib/quote-discount";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Page, Text, View, StyleSheet, Image, pdf } from "@react-pdf/renderer";
import { amountInWords, round2 } from "@/lib/accounting/money";
import { getCompanyConfig } from "@/lib/company";
import { formatQuoteTaxAnalysis } from "@/lib/quote-tax-analysis";
import { calculateQuoteTotals } from "@/lib/tax";
import {
  formatTotalsQuantity,
  quoteProductLinesForTotals,
} from "@/lib/quote-preview-display";
import { PDF_FONT_FAMILY, pdfFontBold } from "@/lib/pdf/fonts";
import { PdfUnicodeText } from "@/lib/pdf/pdf-unicode-text";
import {
  QUOTE_CLOSING,
  QUOTE_TEMPLATE_BLUE,
  QUOTE_TEMPLATE_BORDER,
  QUOTE_TEMPLATE_HEADER,
  formatQuoteAmount,
  formatQuoteHsn,
  formatQuoteQty,
  formatQuoteRateLabel,
  quoteGstSplitFromAmounts,
  quoteLineDetails,
  formatTaxAnalysis,
  quoteBankDetailsLines,
  collapseDuplicateContactPipeSegments,
  formatQuoteContactFooterLine1,
  quoteContactFooterLines,
  quoteIntro,
  quoteSellerHeader,
  quoteSignatoryName,
} from "@/lib/quote-format";
import { resolveQuoteBuyerDisplay } from "@/lib/quote-buyer-address";
import { visibleQuoteTerms } from "@/lib/quote-commercial";

type JpegSource = { data: Buffer; format: "jpg" };

const jpegCache = new Map<string, JpegSource>();

function loadJpeg(filename: string): JpegSource {
  const cached = jpegCache.get(filename);
  if (cached) return cached;
  const loaded: JpegSource = {
    data: Buffer.from(
      readFileSync(path.join(process.cwd(), "public", filename))
    ),
    format: "jpg",
  };
  jpegCache.set(filename, loaded);
  return loaded;
}

function letterheadSrc() {
  return loadJpeg("quote-letterhead.jpeg");
}

function stampSrc() {
  return loadJpeg("quote-stamp.jpeg");
}

const BORDER = QUOTE_TEMPLATE_BORDER;

const styles = StyleSheet.create({
  page: {
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 9,
    paddingTop: 88,
    paddingBottom: 108,
    paddingLeft: 36,
    paddingRight: 18,
    backgroundColor: "#FFFFFF",
    color: "#000000",
  },
  letterheadWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  letterhead: {
    width: 595.28,
    height: 80.2,
    objectFit: "fill",
  },
  sellerHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: BORDER,
    gap: 8,
  },
  sellerLogo: {
    width: 56,
    height: 40,
    objectFit: "contain",
  },
  sellerIdentity: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    columnGap: 12,
  },
  sellerName: {
    fontSize: 11,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    marginBottom: 2,
  },
  sellerText: {
    fontSize: 9,
    lineHeight: 1.35,
    marginBottom: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  toCol: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: "42%",
    paddingRight: 8,
  },
  toLabel: {
    fontSize: 9,
    marginBottom: 2,
  },
  quoteTitle: {
    flexShrink: 0,
    fontSize: 13,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "underline",
    paddingHorizontal: 10,
  },
  detailsCol: {
    flex: 1,
    flexShrink: 0,
    minWidth: 158,
    paddingLeft: 8,
    alignItems: "flex-end",
  },
  detailsInner: {
    width: 158,
    marginTop: 8,
  },
  gstinBold: {
    fontSize: 9,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    marginBottom: 8,
    textAlign: "left",
    lineHeight: 1.5,
  },
  detailRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  detailLabel: {
    width: 42,
    fontSize: 9,
    lineHeight: 1.5,
  },
  detailValue: {
    fontSize: 9,
    lineHeight: 1.5,
  },
  buyerName: {
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: QUOTE_TEMPLATE_BLUE,
    marginBottom: 2,
  },
  buyerText: {
    fontSize: 9,
    color: QUOTE_TEMPLATE_BLUE,
    lineHeight: 1.3,
    marginBottom: 1,
  },
  gstinInline: {
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: QUOTE_TEMPLATE_BLUE,
  },
  subject: {
    fontSize: 9,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    textDecoration: "underline",
    marginTop: 4,
    marginBottom: 6,
  },
  dear: {
    fontSize: 9,
    marginBottom: 2,
  },
  intro: {
    fontSize: 9,
    marginTop: 8,
    marginBottom: 8,
    lineHeight: 1.35,
  },
  table: {
    width: "100%",
    borderWidth: 0.6,
    borderColor: BORDER,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: QUOTE_TEMPLATE_HEADER,
    borderBottomWidth: 0.6,
    borderBottomColor: BORDER,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: BORDER,
    minHeight: 22,
  },
  th: {
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    fontSize: 8,
    paddingVertical: 4,
    paddingHorizontal: 3,
    borderRightWidth: 0.6,
    borderRightColor: BORDER,
  },
  td: {
    fontSize: 8,
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderRightWidth: 0.6,
    borderRightColor: BORDER,
  },
  tdBold: {
    fontSize: 8,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderRightWidth: 0.6,
    borderRightColor: BORDER,
  },
  lastCell: {
    borderRightWidth: 0,
  },
  colSn: { width: "5%" },
  colDesc: { width: "32%" },
  colHsn: { width: "10%" },
  colQty: { width: "10%" },
  colRate: { width: "11%" },
  colGst: { width: "7%" },
  colTax: { width: "10%" },
  colAmt: { width: "15%" },
  colDescWide: { width: "49%" },
  colDescNoHsn: { width: "42%" },
  colDescNoGstNoHsn: { width: "59%" },
  colAmtWide: { width: "15%" },
  center: { textAlign: "center" },
  right: { textAlign: "right" },
  lineDetails: {
    fontSize: 7.5,
    fontFamily: PDF_FONT_FAMILY,
    marginTop: 2,
    lineHeight: 1.3,
  },
  wordsRow: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: BORDER,
  },
  wordsCell: {
    width: "68%",
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRightWidth: 0.6,
    borderRightColor: BORDER,
  },
  grandLabel: {
    width: "17%",
    fontSize: 8,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    paddingVertical: 5,
    paddingHorizontal: 3,
    borderRightWidth: 0.6,
    borderRightColor: BORDER,
    textAlign: "center",
  },
  grandValue: {
    width: "15%",
    fontSize: 8,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    paddingVertical: 5,
    paddingHorizontal: 3,
    textAlign: "right",
  },
  taxAnalysis: {
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  termsTitle: {
    fontSize: 11,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    textDecoration: "underline",
    marginTop: 10,
    marginBottom: 4,
  },
  termsLine: {
    fontSize: 10,
    marginBottom: 2,
  },
  closing: {
    fontSize: 9,
    lineHeight: 1.4,
    marginTop: 10,
    marginBottom: 10,
  },
  regards: {
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    marginBottom: 2,
  },
  yours: {
    fontSize: 9,
    marginBottom: 6,
  },
  signBlock: {
    marginTop: 2,
    alignItems: "flex-start",
  },
  stamp: {
    width: 62,
    height: 55,
    objectFit: "contain",
    marginBottom: 4,
  },
  signName: {
    fontSize: 9,
  },
  footer: {
    position: "absolute",
    left: 36,
    right: 18,
    bottom: 18,
    borderTopWidth: 0.5,
    borderTopColor: BORDER,
    paddingTop: 5,
  },
  footerLine: {
    fontSize: 7.5,
    textAlign: "center",
    marginBottom: 1.5,
    lineHeight: 1.3,
  },
  pageNumber: {
    fontSize: 8,
    textAlign: "right",
    marginTop: 2,
  },
});

export type QuotePdfData = {
  quoteNumber: string;
  createdAt: string;
  status: string;
  withGst: boolean;
  showHsn?: boolean;
  showUnit?: boolean;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin?: string;
  paymentTerms?: string;
  introText?: string;
  termsText?: string;
  closingText?: string;
  subtotal: number;
  discountAmount: number;
  discountPercent?: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  otherTaxAmount: number;
  otherTaxLabel: string;
  deliveryCharge: number;
  grandTotal: number;
  company: {
    name: string;
    tagline?: string;
    services?: string;
    address: string;
    gstin: string;
    email: string;
    phone: string;
    mobile?: string;
    website?: string;
    signatory?: string;
    bankName?: string;
    bankBranch?: string;
    bankIfsc?: string;
    bankAccount?: string;
    bankAccountType?: string;
    logoUrl?: string;
  };
  lineItems: Array<{
    description: string;
    aliasName?: string;
    qty: number;
    unit: string;
    unitPrice: number;
    discountPercent?: number;
    taxInclusive?: boolean;
    taxRate: number;
    lineTotal: number;
    taxAmount: number;
    amount: number;
    hsnCode?: string;
    productCode?: string;
    warrantyLabel?: string;
  }>;
};

export function QuoteDocument({ data }: { data: QuotePdfData }) {
  const buyerTitle = data.buyerCompany || data.buyerName || "—";
  const contactPhone = data.company.mobile || data.company.phone;
  const signatory = quoteSignatoryName(data.company.signatory);
  const intro = data.introText?.trim() || quoteIntro(data.company.name);
  const terms = visibleQuoteTerms(data.termsText);
  const termLines = terms ? terms.split("\n") : [];
  const termsHeadingLineCount = Math.min(2, termLines.length);
  const termsHeadingLines = termLines.slice(0, termsHeadingLineCount);
  const termsRestLines = termLines.slice(termsHeadingLineCount);
  const closing = data.closingText?.trim() || QUOTE_CLOSING;
  const withGst = data.withGst;
  const totalTax = withGst ? data.gstAmount : 0;
  const totalQtyLabel = formatTotalsQuantity(data.lineItems, data.showUnit);
  const taxableAmount = Math.max(
    0,
    round2(
      data.subtotal -
        data.discountAmount +
        (withGst && data.deliveryCharge > 0 ? data.deliveryCharge : 0)
    )
  );
  const showHsn = data.showHsn !== false;
  const bankLines = quoteBankDetailsLines(data.company);
  const contactLines = quoteContactFooterLines(data.company);
  const contactFooterLine1 = formatQuoteContactFooterLine1(data.company);

  const signPhone = contactPhone ? contactPhone.replace(/^\+91\s*/, "").trim() : "";
  const words = amountInWords(data.grandTotal, "").replace(/\s+/g, " ").trim();
  const gstSplit = quoteGstSplitFromAmounts(data);
  const companyConfig = getCompanyConfig();
  const productLinesForTax = quoteProductLinesForTotals(data.lineItems);
  const calc = calculateQuoteTotals({
    lines: productLinesForTax.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      discountPercent: line.discountPercent ?? 0,
      taxInclusive: line.taxInclusive,
    })),
    withGst: data.withGst,
    buyerState: data.buyerState,
    buyerGstin: data.buyerGstin,
    sellerState: companyConfig.sellerState,
    deliveryCharge: data.deliveryCharge,
    discountAmount: data.discountAmount,
    discountPercent: data.discountPercent ?? 0,
    otherTaxAmount: data.otherTaxAmount,
  });
  const taxAnalysis = formatQuoteTaxAnalysis({
    calc: {
      ...calc,
      gstSplit: calc.gstSplit ?? gstSplit,
    },
    withGst,
    lines: data.lineItems.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      discountPercent: line.discountPercent,
      taxInclusive: line.taxInclusive,
    })),
    discountPercent: data.discountPercent,
    otherTaxAmount: data.otherTaxAmount,
    otherTaxLabel: data.otherTaxLabel,
  });
  const { buyerAddress: buyerAddressDisplay, buyerContact } = resolveQuoteBuyerDisplay({
    buyerAddress: data.buyerAddress,
    buyerState: data.buyerState,
    buyerPhone: data.buyerPhone,
    buyerGstin: data.buyerGstin,
  });
  const seller = quoteSellerHeader(data.company);

  const descCol = showHsn
    ? withGst
      ? styles.colDesc
      : styles.colDescWide
    : withGst
      ? styles.colDescNoHsn
      : styles.colDescNoGstNoHsn;
  const amtCol = withGst ? styles.colAmt : styles.colAmtWide;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.letterheadWrap} fixed>
          <Image src={letterheadSrc()} style={styles.letterhead} />
        </View>

        {seller.name || seller.gstin ? (
          <View style={styles.sellerHeader}>
            {seller.logoSrc?.startsWith("/") ? (
              <Image
                src={loadJpeg(seller.logoSrc.replace(/^\//, ""))}
                style={styles.sellerLogo}
              />
            ) : seller.logoSrc ? (
              <Image src={seller.logoSrc} style={styles.sellerLogo} />
            ) : null}
            <View style={styles.sellerIdentity}>
              {seller.name ? <Text style={styles.sellerName}>{seller.name}</Text> : null}
              {seller.gstin ? (
                <Text style={[styles.sellerText, pdfFontBold]}>
                  GSTIN: {seller.gstin}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.headerRow}>
          <View style={styles.toCol}>
            <Text style={styles.toLabel}>To,</Text>
            <Text style={styles.buyerName}>{buyerTitle}</Text>
            {data.buyerName && data.buyerCompany && data.buyerName !== data.buyerCompany ? (
              <Text style={styles.buyerText}>{data.buyerName}</Text>
            ) : null}
            {buyerAddressDisplay ? (
              <Text style={styles.buyerText}>{buyerAddressDisplay}</Text>
            ) : null}
            {buyerContact.lead ? (
              <Text style={styles.buyerText}>{buyerContact.lead}</Text>
            ) : null}
            {buyerContact.gstin ? (
              <Text style={styles.buyerText}>
                <Text style={styles.gstinInline}>Buyer GSTIN: {buyerContact.gstin}</Text>
              </Text>
            ) : null}
            {data.buyerEmail ? <Text style={styles.buyerText}>Email: {data.buyerEmail}</Text> : null}
          </View>
          <Text style={styles.quoteTitle}>Quotation</Text>
          <View style={styles.detailsCol}>
            <View style={styles.detailsInner}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Ref No:</Text>
                <Text style={styles.detailValue}>{data.quoteNumber}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Date:</Text>
                <Text style={styles.detailValue}>{data.createdAt}</Text>
              </View>
            </View>
          </View>
        </View>

        <Text style={styles.subject}>Subject: Quotation</Text>
        <Text style={styles.dear}>Dear Sir,</Text>
        <Text style={styles.intro}>{intro}</Text>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.colSn, styles.center]}>SN</Text>
            <Text style={[styles.th, descCol]}>Description of Goods</Text>
            {showHsn ? (
              <Text style={[styles.th, styles.colHsn, styles.center]}>HSN</Text>
            ) : null}
            <Text style={[styles.th, styles.colQty, styles.center]}>Qty</Text>
            <Text style={[styles.th, styles.colRate, styles.right]}>Unit Rate</Text>
            {withGst ? (
              <>
                <Text style={[styles.th, styles.colGst, styles.center]}>GST</Text>
                <Text style={[styles.th, styles.colTax, styles.right]}>Tax</Text>
              </>
            ) : null}
            <Text style={[styles.th, amtCol, styles.right, styles.lastCell]}>
              {withGst ? "Amount\nincl. GST" : "Amount"}
            </Text>
          </View>

          {data.lineItems.map((line, i) => {
            const displayName = line.aliasName?.trim() || line.description;
            const details = line.aliasName?.trim()
              ? quoteLineDetails(line.aliasName, line.description)
              : "";
            const warranty = line.warrantyLabel?.trim() || "";
            const detailBlock = [details, warranty ? `Warranty: ${warranty}` : ""]
              .filter(Boolean)
              .join("\n");
            const rate = formatQuoteRateLabel(
              preTaxUnitPrice(line, withGst),
              line.discountPercent
            );
            return (
              <View key={i} style={styles.tableRow} wrap={false}>
                <Text style={[styles.td, styles.colSn, styles.center]}>{i + 1}</Text>
                <View style={[styles.td, descCol]}>
                  <PdfUnicodeText bold style={{ ...pdfFontBold, fontSize: 8 }}>
                    {displayName || "—"}
                  </PdfUnicodeText>
                  {detailBlock ? (
                    <PdfUnicodeText style={styles.lineDetails}>{detailBlock}</PdfUnicodeText>
                  ) : null}
                </View>
                {showHsn ? (
                  <Text style={[styles.td, styles.colHsn, styles.center]}>
                    {formatQuoteHsn(line.hsnCode)}
                  </Text>
                ) : null}
                <Text style={[styles.td, styles.colQty, styles.center]}>
                  {formatQuoteQty(line.qty, line.unit, data.showUnit)}
                </Text>
                <Text style={[styles.td, styles.colRate, styles.right]}>
                  {rate.amount}
                  {rate.discountLabel ? `\n${rate.discountLabel}` : ""}
                </Text>
                {withGst ? (
                  <>
                    <Text style={[styles.td, styles.colGst, styles.center]}>{line.taxRate}%</Text>
                    <Text style={[styles.td, styles.colTax, styles.right]}>
                      {formatQuoteAmount(line.taxAmount)}
                    </Text>
                  </>
                ) : null}
                <Text style={[styles.tdBold, amtCol, styles.right, styles.lastCell]}>
                  {formatQuoteAmount(line.amount)}
                  {withGst ? "\nincl. GST" : ""}
                </Text>
              </View>
            );
          })}

          <View wrap={false}>
            <View style={styles.tableRow}>
              <Text style={[styles.td, styles.colSn]} />
              <Text style={[styles.td, descCol]} />
              {showHsn ? <Text style={[styles.td, styles.colHsn]} /> : null}
              <Text style={[styles.tdBold, styles.colQty, styles.center]}>
                {totalQtyLabel}
              </Text>
              {withGst ? (
                <>
                  <Text style={[styles.td, styles.colRate]} />
                  <Text style={[styles.tdBold, styles.colGst, styles.center]}>Total</Text>
                  <Text style={[styles.tdBold, styles.colTax, styles.right]}>
                    {formatQuoteAmount(totalTax)}
                  </Text>
                </>
              ) : (
                <Text style={[styles.tdBold, styles.colRate, styles.right]}>Total</Text>
              )}
              <Text style={[styles.tdBold, amtCol, styles.right, styles.lastCell]}>
                {formatQuoteAmount(data.grandTotal)}
              </Text>
            </View>

            <View style={styles.wordsRow}>
              <Text style={styles.wordsCell}>Amount in Words: {words}</Text>
              <Text style={styles.grandLabel}>
                {withGst ? "Grand total\nincl. GST" : "Grand total"}
              </Text>
              <Text style={styles.grandValue}>{formatQuoteAmount(data.grandTotal)}</Text>
            </View>
            <View>
              <Text style={styles.taxAnalysis}>{taxAnalysis}</Text>
            </View>
          </View>
        </View>

        {terms ? (
          <>
            <View wrap={false}>
              <Text style={styles.termsTitle}>Terms & Conditions:</Text>
              {termsHeadingLines.map((line, i) => (
                <Text key={`term-head-${i}`} style={styles.termsLine}>
                  {line || " "}
                </Text>
              ))}
            </View>
            {termsRestLines.map((line, i) => (
              <Text key={`term-rest-${i}`} style={styles.termsLine}>
                {line || " "}
              </Text>
            ))}
          </>
        ) : null}
        <View wrap={false}>
          <Text style={styles.closing}>{closing}</Text>
          <Text style={styles.regards}>With thanks and best regards,</Text>
          <Text style={styles.yours}>Yours sincerely</Text>
          <View style={styles.signBlock}>
            <Image src={stampSrc()} style={styles.stamp} />
            <Text style={styles.signName}>
              {signatory}
              {signPhone ? ` (${signPhone})` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.footer} fixed wrap={false}>
          {bankLines.line1 ? <Text style={styles.footerLine}>{bankLines.line1}</Text> : null}
          {bankLines.line2 ? <Text style={styles.footerLine}>{bankLines.line2}</Text> : null}
          {contactFooterLine1 ? (
            <Text style={styles.footerLine}>
              {collapseDuplicateContactPipeSegments(contactFooterLine1)}
            </Text>
          ) : null}
          {contactLines.line2 ? (
            <Text style={styles.footerLine}>{contactLines.line2}</Text>
          ) : null}
          <Text
            style={styles.pageNumber}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function renderQuotePdf(data: QuotePdfData): Promise<Buffer> {
  const doc = <QuoteDocument data={data} />;
  const result = await pdf(doc).toBuffer();
  if (Buffer.isBuffer(result)) return result;
  if (result instanceof Uint8Array) return Buffer.from(result);
  return streamToBuffer(result as NodeJS.ReadableStream);
}
