import type { CampaignRecipientMode } from "@prisma/client";
import {
  CAMPAIGN_INVALID_PHONE_SKIP_REASON,
  normalizeDialableIndianPhone,
} from "@/lib/campaigns/campaign-dialable-phone";
import { renderCampaignMessage, type TemplateVars } from "@/lib/campaigns/template";

export type RecipientSeed = {
  phone: string;
  name?: string;
  company?: string;
  email?: string;
  sourceRef?: string;
  contactId?: string;
  rfqId?: string;
};

export type CsvRecipientRow = {
  phone: string;
  name?: string;
  company?: string;
  email?: string;
};

export type BuiltCampaignRecipient = RecipientSeed & {
  messageBody: string;
  status: "PENDING" | "SKIPPED";
  skipReason: string;
};

export type BuildCampaignRecipientsResult = {
  recipients: BuiltCampaignRecipient[];
  skippedCount: number;
  pendingCount: number;
};

function normalizePhone(raw: string) {
  return normalizeDialableIndianPhone(raw) || "";
}

export function dedupeRecipientsByPhone(seeds: RecipientSeed[]): RecipientSeed[] {
  const seen = new Set<string>();
  const out: RecipientSeed[] = [];
  for (const row of seeds) {
    const phone = normalizePhone(row.phone);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push({ ...row, phone });
  }
  return out;
}

function recipientFromSeed(seed: RecipientSeed, messageTemplate: string): BuiltCampaignRecipient {
  const dialable = normalizeDialableIndianPhone(seed.phone);
  if (!dialable) {
    return {
      ...seed,
      phone: String(seed.phone || "").replace(/\D/g, "").slice(0, 20),
      messageBody: "",
      status: "SKIPPED",
      skipReason: CAMPAIGN_INVALID_PHONE_SKIP_REASON,
    };
  }
  return {
    ...seed,
    phone: dialable,
    messageBody: renderCampaignMessage(messageTemplate, {
      ...seed,
      phone: dialable,
    } as TemplateVars),
    status: "PENDING",
    skipReason: "",
  };
}

function finalizeRecipients(
  seeds: RecipientSeed[],
  messageTemplate: string
): BuiltCampaignRecipient[] {
  const built = seeds.map((seed) => recipientFromSeed(seed, messageTemplate));
  const pendingByPhone = new Map<string, BuiltCampaignRecipient>();
  const skipped: BuiltCampaignRecipient[] = [];

  for (const row of built) {
    if (row.status === "SKIPPED") {
      skipped.push(row);
      continue;
    }
    if (!pendingByPhone.has(row.phone)) {
      pendingByPhone.set(row.phone, row);
    }
  }

  return [...pendingByPhone.values(), ...skipped];
}

export function buildRecipientsFromCsvRows(
  rows: CsvRecipientRow[],
  messageTemplate: string
): BuiltCampaignRecipient[] {
  const seeds = rows.map((r) => ({
    phone: r.phone,
    name: r.name || "",
    company: r.company || "",
    email: r.email || "",
    sourceRef: "csv",
  }));
  return finalizeRecipients(dedupeRecipientsByPhone(seeds), messageTemplate);
}

export function buildRecipientsFromTelemarketing(
  contacts: Array<{
    id: string;
    phone: string;
    name: string;
    company: string;
    email: string;
  }>,
  messageTemplate: string,
  selectedIds?: string[]
): BuiltCampaignRecipient[] {
  const filtered = selectedIds?.length
    ? contacts.filter((c) => selectedIds.includes(c.id))
    : contacts;
  const seeds: RecipientSeed[] = filtered.map((c) => ({
    phone: c.phone,
    name: c.name,
    company: c.company,
    email: c.email,
    sourceRef: c.id,
    contactId: c.id,
  }));
  return finalizeRecipients(seeds, messageTemplate);
}

export function buildRecipientsFromLeads(
  leads: Array<{
    id: string;
    customerPhone: string;
    customerName: string;
    customerCompany: string;
    customerEmail: string;
  }>,
  messageTemplate: string,
  selectedIds?: string[]
): BuiltCampaignRecipient[] {
  const filtered = selectedIds?.length
    ? leads.filter((l) => selectedIds.includes(l.id))
    : leads;
  const seeds: RecipientSeed[] = filtered.map((l) => ({
    phone: l.customerPhone,
    name: l.customerName,
    company: l.customerCompany,
    email: l.customerEmail,
    sourceRef: l.id,
    rfqId: l.id,
  }));
  return finalizeRecipients(seeds, messageTemplate);
}

export type BuildRecipientsInput = {
  mode: CampaignRecipientMode;
  messageTemplate: string;
  telemarketingContacts?: Parameters<typeof buildRecipientsFromTelemarketing>[0];
  leads?: Parameters<typeof buildRecipientsFromLeads>[0];
  csvRows?: CsvRecipientRow[];
  selectedIds?: string[];
};

export function buildCampaignRecipients(
  input: BuildRecipientsInput
): BuildCampaignRecipientsResult {
  let recipients: BuiltCampaignRecipient[] = [];
  switch (input.mode) {
    case "TELEMARKETING":
      recipients = buildRecipientsFromTelemarketing(
        input.telemarketingContacts || [],
        input.messageTemplate,
        input.selectedIds
      );
      break;
    case "LEADS":
      recipients = buildRecipientsFromLeads(
        input.leads || [],
        input.messageTemplate,
        input.selectedIds
      );
      break;
    case "CSV":
    default:
      recipients = buildRecipientsFromCsvRows(
        input.csvRows || [],
        input.messageTemplate
      );
      break;
  }

  const skippedCount = recipients.filter((row) => row.status === "SKIPPED").length;
  const pendingCount = recipients.filter((row) => row.status === "PENDING").length;
  return { recipients, skippedCount, pendingCount };
}