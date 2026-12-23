import type { CampaignRecipientMode, Prisma, PrismaClient } from "@prisma/client";
import { buildCampaignRecipients } from "@/lib/campaigns/recipients";

const PREVIEW_FETCH_LIMIT = 5000;

export type BulkCampaignRecipientMode = Extract<
  CampaignRecipientMode,
  "TELEMARKETING" | "LEADS"
>;

export function telemarketingCampaignRecipientWhere(
  selectedIds?: string[]
): Prisma.TelemarketingContactWhereInput {
  return {
    archivedAt: null,
    phone: { not: "" },
    ...(selectedIds?.length ? { id: { in: selectedIds } } : {}),
  };
}

export function leadsCampaignRecipientWhere(
  selectedIds?: string[]
): Prisma.RfqWhereInput {
  return {
    archivedAt: null,
    intakeKind: "REQUIREMENT",
    customerPhone: { not: "" },
    ...(selectedIds?.length ? { id: { in: selectedIds } } : {}),
  };
}

export async function fetchTelemarketingContactsForCampaign(
  prisma: PrismaClient,
  selectedIds?: string[]
) {
  return prisma.telemarketingContact.findMany({
    where: telemarketingCampaignRecipientWhere(selectedIds),
    select: { id: true, phone: true, name: true, company: true, email: true },
    take: PREVIEW_FETCH_LIMIT,
  });
}

export async function fetchLeadsForCampaign(prisma: PrismaClient, selectedIds?: string[]) {
  return prisma.rfq.findMany({
    where: leadsCampaignRecipientWhere(selectedIds),
    select: {
      id: true,
      customerPhone: true,
      customerName: true,
      customerCompany: true,
      customerEmail: true,
    },
    take: PREVIEW_FETCH_LIMIT,
  });
}

/** Same eligibility + dedupe rules as POST /api/campaigns/[id]/recipients. */
export async function countEligibleBulkCampaignRecipients(
  prisma: PrismaClient,
  mode: BulkCampaignRecipientMode,
  selectedIds?: string[]
): Promise<number> {
  const messageTemplate = " ";
  if (mode === "TELEMARKETING") {
    const telemarketingContacts = await fetchTelemarketingContactsForCampaign(
      prisma,
      selectedIds
    );
    return buildCampaignRecipients({
      mode: "TELEMARKETING",
      messageTemplate,
      telemarketingContacts,
      selectedIds,
    }).pendingCount;
  }
  const leads = await fetchLeadsForCampaign(prisma, selectedIds);
  return buildCampaignRecipients({
    mode: "LEADS",
    messageTemplate,
    leads,
    selectedIds,
  }).pendingCount;
}

export function bulkRecipientPreviewLabel(
  mode: BulkCampaignRecipientMode,
  count: number | null,
  loading: boolean
): string {
  const noun =
    mode === "LEADS" ? "active leads" : "active telemarketing contacts";
  if (loading) return `Loading count…`;
  if (count == null) return `All ${noun} with phone numbers will be included.`;
  return `Will include ${count} ${noun} with phone numbers`;
}