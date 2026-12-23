import type { QuoteSource, RfqChannel } from "@prisma/client";

export const QUOTE_SOURCE_LABELS: Record<QuoteSource, string> = {
  MANUAL_ENTRY: "Manual Entry",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  WEB_FORM: "Web form",
  MARKETPLACE: "Marketplace",
  MANUAL: "Manual",
  REFERRAL: "Referral",
  IMPORT: "Import",
  API: "API",
  OTHER: "Other",
};

const RFQ_CHANNELS = new Set<string>([
  "WHATSAPP",
  "EMAIL",
  "WEB_FORM",
  "MARKETPLACE",
  "MANUAL",
  "REFERRAL",
  "IMPORT",
  "API",
  "OTHER",
]);

/** A quote made from a lead keeps that lead's intake channel. */
export function quoteSourceFromRfqChannel(channel: RfqChannel | string): QuoteSource {
  if (RFQ_CHANNELS.has(channel)) return channel as QuoteSource;
  return "OTHER";
}

export function quoteSourceLabel(source: QuoteSource | string | null | undefined): string {
  if (source && source in QUOTE_SOURCE_LABELS) {
    return QUOTE_SOURCE_LABELS[source as QuoteSource];
  }
  return QUOTE_SOURCE_LABELS.MANUAL_ENTRY;
}

export type QuoteListLead = {
  id: string;
  leadNumber: string;
  customerCompany: string;
  customerName: string;
  subject: string;
};

/** Lead number plus the customer or subject shown in the quotes Source cell. */
export function quoteLeadSourceDetail(lead: QuoteListLead): string {
  const who =
    lead.customerCompany.trim() || lead.customerName.trim() || lead.subject.trim();
  return who ? `${lead.leadNumber} · ${who}` : lead.leadNumber;
}
