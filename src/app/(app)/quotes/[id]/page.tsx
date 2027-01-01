import { notFound, redirect } from "next/navigation";
import { QuoteBuilder, type QuoteFormState } from "@/components/quote-builder";
import { QuoteLifecyclePanel } from "@/components/quote-lifecycle-panel";
import { QuoteAccountingActions } from "@/components/quote-accounting-actions";
import type { QuoteRequirementContext } from "@/components/quote-requirement-sidebar";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { quoteScopeWhere } from "@/lib/access/where";
import { getCompanyConfig } from "@/lib/company";
import { prisma } from "@/lib/prisma";
import { productCatalogMrpValue } from "@/lib/product-list-display";
import { decimalToNumber } from "@/lib/quotes";
import { extractRfqItems } from "@/lib/rfq-items";
import type { ManualOverrides } from "@/lib/tax";
import { formatQuoteInstant } from "@/lib/quote-format";
import {
  hydrateQuoteEditorLineCatalogFromStored,
  hydrateQuoteEditorLineDescriptionFromStored,
} from "@/lib/quote-editor-initial-hydration";
import {
  quoteCreateProformaBlocked,
  quoteHeaderDisplayStatus,
} from "@/lib/invoice-detail-display";
import { leadOwnerLabel } from "@/components/leads/leads-workbench-helpers";

type Props = { params: Promise<{ id: string }> };

export default async function EditQuotePage({ params }: Props) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) redirect("/login");
  const { id } = await params;
  if (id === "new") {
    const company = getCompanyConfig();
    return <QuoteBuilder sellerState={company.sellerState} company={company} />;
  }
  if (/^Q-\d{4}-/i.test(id)) {
    const byNumber = await prisma.quote.findFirst({
      where: { quoteNumber: id, ...quoteScopeWhere(scope) },
      select: { id: true },
    });
    if (byNumber && byNumber.id !== id) {
      redirect(`/quotes/${byNumber.id}`);
    }
  }
  const quote = await prisma.quote.findFirst({
    where: { id, ...quoteScopeWhere(scope) },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      lineItems: {
        orderBy: { sortOrder: "asc" },
        include: {
          product: {
            select: {
              code: true,
              sourceProductId: true,
              hsnCode: true,
              name: true,
              description: true,
              lastPrice: true,
              offerPrice: true,
              basePrice: true,
              mrp: true,
            },
          },
        },
      },
      rfq: {
        select: {
          id: true,
          leadNumber: true,
          channel: true,
          subject: true,
          rawText: true,
          parsedCategory: true,
          parsedSpecs: true,
          productSelections: true,
          customerName: true,
          customerCompany: true,
          customerEmail: true,
          customerPhone: true,
        },
      },
      _count: { select: { attachments: true } },
      proformaInvoices: {
        select: {
          amountPaid: true,
          invoices: {
            select: {
              id: true,
              status: true,
              total: true,
              balanceDue: true,
              proformaInvoiceId: true,
            },
          },
        },
      },
    },
  });
  if (!quote) notFound();

  const requirementContext: QuoteRequirementContext | null = quote.rfq
    ? {
        rfqId: quote.rfq.id,
        leadNumber: quote.rfq.leadNumber,
        subject: quote.rfq.subject,
        category: quote.rfq.parsedCategory,
        customerName: quote.rfq.customerName,
        customerCompany: quote.rfq.customerCompany,
        rawText: quote.rfq.rawText ?? "",
        parsedSpecs: quote.rfq.parsedSpecs,
        items: extractRfqItems(quote.rfq.parsedSpecs, quote.rfq.rawText ?? "").map(
          (item) => ({
            lineNumber: item.lineNumber,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            brand: item.brand,
            model: item.model,
            code: item.code,
          })
        ),
      }
    : null;

  const company = getCompanyConfig();
  const initial: QuoteFormState = {
    id: quote.id,
    quoteNumber: quote.quoteNumber,
    quoteName: quote.quoteName || "",
    buyerName: quote.buyerName,
    buyerCompany: quote.buyerCompany,
    buyerEmail: quote.buyerEmail,
    buyerPhone: quote.buyerPhone,
    buyerState: quote.buyerState,
    buyerAddress: quote.buyerAddress,
    buyerGstin: quote.buyerGstin,
    withGst: quote.withGst,
    showHsn: quote.showHsn !== false,
    showUnit: quote.showUnit !== false,
    gstMode: (quote.gstMode as QuoteFormState["gstMode"]) || "AUTO",
    deliveryCharge: decimalToNumber(quote.deliveryCharge),
    discountPercent: decimalToNumber(quote.discountPercent),
    discountAmount: decimalToNumber(quote.discountAmount),
    otherTaxAmount: decimalToNumber(quote.otherTaxAmount),
    otherTaxLabel: quote.otherTaxLabel,
    notes: "",
    quoteDate: formatQuoteInstant(quote.issuedAt ?? quote.createdAt, "yyyy-MM-dd"),
    introText: quote.introText || "",
    termsText: quote.termsText || "",
    closingText: quote.closingText || "",
    status: quote.status === "DRAFT" ? "DRAFT" : "SENT",
    version: quote.version,
    serverUpdatedAt: quote.updatedAt.toISOString(),
    manualOverrides: (quote.manualOverrides as ManualOverrides) || {},
    subtotal: decimalToNumber(quote.subtotal),
    gstAmount: decimalToNumber(quote.gstAmount),
    grandTotal: decimalToNumber(quote.grandTotal),
    lineItems: quote.lineItems.map((li) => {
      const aliasName = li.aliasName || li.product?.name || "";
      const catalogHydrated = hydrateQuoteEditorLineCatalogFromStored({
        aliasName,
        productId: li.productId,
        customItem: li.customItem,
        rfqLineId: li.rfqLineId,
        rfqProductSelections: quote.rfq?.productSelections ?? null,
        product: li.product
          ? {
              name: li.product.name,
              description: li.product.description,
            }
          : null,
        catalogName: li.product?.name || "",
        catalogCode: li.product?.code || "",
        catalogSourceId: li.product?.sourceProductId || null,
      });
      return {
      key: li.id,
      productId: catalogHydrated.productId,
      description: hydrateQuoteEditorLineDescriptionFromStored({
        aliasName,
        lineDescription: li.description,
        productId: li.productId,
        customItem: li.customItem,
        rfqLineId: li.rfqLineId,
        rfqProductSelections: quote.rfq?.productSelections ?? null,
        product: li.product
          ? {
              name: li.product.name,
              description: li.product.description,
            }
          : null,
      }),
      aliasName,
      catalogName: catalogHydrated.catalogName,
      catalogCode: catalogHydrated.catalogCode,
      catalogSourceId: catalogHydrated.catalogSourceId,
      qty: decimalToNumber(li.qty),
      unit: li.unit,
      unitPrice: decimalToNumber(li.unitPrice),
      costPrice: li.costPrice != null ? decimalToNumber(li.costPrice) : null,
      costVendorName: li.costVendorName || "",
      discountPercent: decimalToNumber(li.discountPercent),
      taxInclusive: li.taxInclusive,
      warrantyQty: li.warrantyQty ?? 0,
      warrantyUnit:
        li.warrantyUnit === "months" || li.warrantyUnit === "days"
          ? li.warrantyUnit
          : "years",
      warrantyService:
        li.warrantyService === "onsite" ||
        li.warrantyService === "offsite" ||
        li.warrantyService === "both"
          ? li.warrantyService
          : "",
      catalogLastPrice: li.product?.lastPrice != null ? decimalToNumber(li.product.lastPrice) : null,
      catalogOfferPrice:
        li.product?.offerPrice != null ? decimalToNumber(li.product.offerPrice) : null,
      catalogMrp: productCatalogMrpValue(li.product?.mrp, {
        rejectIfEqualsCost:
          li.costPrice != null && decimalToNumber(li.costPrice) > 0
            ? decimalToNumber(li.costPrice)
            : li.product?.basePrice != null
              ? decimalToNumber(li.product.basePrice)
              : null,
      }),
      taxRate: decimalToNumber(li.taxRate),
      hsnCode: li.hsnCode || li.product?.hsnCode || "",
      customItem: li.customItem,
    };
    }),
  };

  const quoteStatusDisplay = quoteHeaderDisplayStatus(
    quote.status,
    quote.proformaInvoices
  );
  const showLifecycle = quote.status !== "DRAFT" || Boolean(quote.sentAt);
  const showAccounting = ["ACCEPTED", "SENT", "INVOICE_GENERATED", "UNDER_NEGOTIATION"].includes(
    quote.status
  );
  const proformaGuard = quoteCreateProformaBlocked({
    proformaInvoices: quote.proformaInvoices,
  });

  return (
    <div className="space-y-4">
      <QuoteBuilder
        initial={initial}
        remarks={quote.remarks}
        sellerState={company.sellerState}
        company={company}
        quoteStatus={quoteStatusDisplay}
        quoteOwnerLabel={leadOwnerLabel(quote.owner)}
        lastReplyIntent={quote.lastReplyIntent}
        rfqId={quote.rfqId || undefined}
        requirementContext={requirementContext}
        attachmentCount={quote._count.attachments}
        sendContext={{
          rfqChannel: quote.rfq?.channel ?? null,
          customerEmail: quote.rfq?.customerEmail,
          customerPhone: quote.rfq?.customerPhone,
        }}
      />
      {showAccounting ? (
        <QuoteAccountingActions
          quoteId={quote.id}
          status={quote.status}
          createProformaBlocked={proformaGuard.blocked}
          createProformaBlockTitle={proformaGuard.title}
        />
      ) : null}
      {showLifecycle ? <QuoteLifecyclePanel quoteId={quote.id} /> : null}
    </div>
  );
}
