import { format } from "date-fns";
import type { Party, ProformaInvoice, ProformaInvoiceLine } from "@prisma/client";
import { getCompanyConfig } from "@/lib/company";
import { decimalToNumber } from "@/lib/quotes";
import { renderInvoicePdf } from "@/lib/pdf/invoice-document";
import { getStateName } from "@/lib/accounting/states";
import { invoicePartyDisplayName } from "@/lib/invoice-display";

type ProformaForPdf = ProformaInvoice & {
  party: Party;
  lines: ProformaInvoiceLine[];
  quote?: { buyerName?: string | null; buyerCompany?: string | null } | null;
};

type AddressLike = {
  line1?: string | null;
  line2?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
};

function formatAddress(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value !== "object") return String(value);
  const a = value as AddressLike;
  return [a.line1 || a.addressLine1, a.line2 || a.addressLine2, a.city, a.state, a.postalCode]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(", ");
}

export function resolveProformaPdfBuyer(proforma: ProformaForPdf) {
  const billing = proforma.billingSnapshot as Record<string, unknown> | null;
  const buyer = (billing?.buyer as Record<string, unknown> | undefined) || billing || {};

  const address = formatAddress(buyer.address);
  const state =
    (typeof buyer.state === "string" && buyer.state) ||
    proforma.party.placeOfSupplyCode ||
    "";

  const displayCompany = invoicePartyDisplayName(proforma.party, proforma.quote);
  const snapshotContact =
    (typeof buyer.name === "string" && buyer.name.trim()) ||
    (typeof buyer.tradeName === "string" && buyer.tradeName.trim()) ||
    "";

  return {
    name:
      snapshotContact && snapshotContact !== displayCompany
        ? snapshotContact
        : "",
    company: displayCompany,
    email:
      (typeof buyer.email === "string" && buyer.email) || proforma.party.email || "",
    phone:
      (typeof buyer.phone === "string" && buyer.phone) || proforma.party.phone || "",
    address,
    state,
    gstin:
      (typeof buyer.gstin === "string" && buyer.gstin) ||
      proforma.party.gstin ||
      undefined,
    placeOfSupplyCode:
      (typeof buyer.placeOfSupplyCode === "string" && buyer.placeOfSupplyCode) ||
      proforma.placeOfSupplyCode,
  };
}

export async function buildProformaPdfBuffer(proforma: ProformaForPdf): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  const company = getCompanyConfig();
  const buyer = resolveProformaPdfBuyer(proforma);

  const cgstAmount = proforma.lines.reduce((s, l) => s + decimalToNumber(l.cgstAmount), 0);
  const sgstAmount = proforma.lines.reduce((s, l) => s + decimalToNumber(l.sgstAmount), 0);
  const igstAmount = proforma.lines.reduce((s, l) => s + decimalToNumber(l.igstAmount), 0);

  const placeLabel =
    getStateName(buyer.placeOfSupplyCode) ||
    buyer.state ||
    buyer.placeOfSupplyCode ||
    "—";

  const buffer = await renderInvoicePdf({
    documentTitle: "PROFORMA INVOICE",
    invoiceNumber: proforma.number,
    issueDate: format(proforma.issueDate, "dd MMM yyyy"),
    status: proforma.status,
    placeOfSupply: placeLabel,
    placeOfSupplyCode: buyer.placeOfSupplyCode,
    buyerGstin: buyer.gstin,
    subtotal: decimalToNumber(proforma.subtotal),
    taxAmount: decimalToNumber(proforma.taxAmount),
    cgstAmount,
    sgstAmount,
    igstAmount,
    roundOff: 0,
    total: decimalToNumber(proforma.total),
    company: {
      name: company.name,
      address: company.address,
      gstin: company.gstin,
      email: company.email,
      phone: company.phone,
      state: company.sellerState,
    },
    buyer: {
      name: buyer.name,
      company: buyer.company,
      email: buyer.email,
      phone: buyer.phone,
      address: buyer.address,
      state: buyer.state,
    },
    lineItems: proforma.lines.map((line) => ({
      description: line.description,
      hsnCode: line.hsnCode ?? undefined,
      qty: decimalToNumber(line.quantity),
      unit: line.uqc,
      unitPrice: decimalToNumber(line.unitPrice),
      taxableValue: decimalToNumber(line.taxableValue),
      taxRate: decimalToNumber(line.taxRate),
      cgstAmount: decimalToNumber(line.cgstAmount),
      sgstAmount: decimalToNumber(line.sgstAmount),
      igstAmount: decimalToNumber(line.igstAmount),
      lineTotal: decimalToNumber(line.lineTotal),
    })),
  });

  return { buffer, filename: `${proforma.number}.pdf` };
}