import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findCampaignForScope, forbiddenJson, notFoundJson } from "@/lib/access/guards";
import {
  andWhere,
  leadScopeWhere,
  telemarketingScopeWhere,
} from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import {
  fetchLeadsForCampaign,
  fetchTelemarketingContactsForCampaign,
} from "@/lib/campaigns/recipient-eligibility";
import { buildCampaignRecipients, type CsvRecipientRow } from "@/lib/campaigns/recipients";
import { pickMappedColumn, type ImportRow } from "@/lib/telemarketing/import";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({
  mode: z.enum(["TELEMARKETING", "LEADS", "CSV"]),
  selectedIds: z.array(z.string()).optional(),
  csvRows: z
    .array(
      z.object({
        phone: z.string(),
        name: z.string().optional(),
        company: z.string().optional(),
        email: z.string().optional(),
      })
    )
    .optional(),
  mapping: z
    .object({
      phone: z.string().optional(),
      name: z.string().optional(),
      company: z.string().optional(),
      email: z.string().optional(),
    })
    .optional(),
  rows: z.array(z.record(z.string(), z.string())).optional(),
});

export async function POST(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id: campaignId } = await params;

  if (!(await findCampaignForScope(campaignId, scope))) return notFoundJson();
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) {
    return notFoundJson();
  }
  if (!["DRAFT", "SCHEDULED", "PAUSED"].includes(campaign.status)) {
    return NextResponse.json({ error: "Campaign is not editable" }, { status: 400 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  let csvRows: CsvRecipientRow[] = parsed.data.csvRows || [];
  if (parsed.data.rows?.length && parsed.data.mapping) {
    csvRows = parsed.data.rows
      .map((row: ImportRow) => ({
        phone: pickMappedColumn(row, parsed.data.mapping?.phone),
        name: pickMappedColumn(row, parsed.data.mapping?.name),
        company: pickMappedColumn(row, parsed.data.mapping?.company),
        email: pickMappedColumn(row, parsed.data.mapping?.email),
      }))
      .filter((r) => r.phone);
  }

  const telemarketingPickerWhere = andWhere(
    telemarketingScopeWhere(scope),
    scope.canAssignTelemarketing ? {} : { assignedToUserId: scope.userId }
  );
  const leadPickerWhere = andWhere(
    leadScopeWhere(scope),
    scope.canAssignTelemarketing ? {} : { assignedToUserId: scope.userId }
  );

  if (
    parsed.data.mode === "TELEMARKETING" &&
    parsed.data.selectedIds?.length &&
    !scope.canAssignTelemarketing
  ) {
    const others = await prisma.telemarketingContact.count({
      where: {
        id: { in: parsed.data.selectedIds },
        NOT: { assignedToUserId: scope.userId },
      },
    });
    if (others > 0) {
      return forbiddenJson("Cannot assign campaign recipients to others");
    }
  }
  if (
    parsed.data.mode === "LEADS" &&
    parsed.data.selectedIds?.length &&
    !scope.canAssignTelemarketing
  ) {
    const others = await prisma.rfq.count({
      where: {
        id: { in: parsed.data.selectedIds },
        NOT: { assignedToUserId: scope.userId },
      },
    });
    if (others > 0) {
      return forbiddenJson("Cannot assign campaign recipients to others");
    }
  }

  const telemarketingContacts =
    parsed.data.mode === "TELEMARKETING"
      ? await fetchTelemarketingContactsForCampaign(
          prisma,
          parsed.data.selectedIds,
          telemarketingPickerWhere
        )
      : [];

  const leads =
    parsed.data.mode === "LEADS"
      ? await fetchLeadsForCampaign(prisma, parsed.data.selectedIds, leadPickerWhere)
      : [];

  const built = buildCampaignRecipients({
    mode: parsed.data.mode,
    messageTemplate: campaign.messageBody,
    telemarketingContacts,
    leads,
    csvRows,
    selectedIds: parsed.data.selectedIds,
  });

  await prisma.$transaction(async (tx) => {
    await tx.campaignRecipient.deleteMany({ where: { campaignId } });
    if (built.recipients.length) {
      await tx.campaignRecipient.createMany({
        data: built.recipients.map((row) => ({
          campaignId,
          phone: row.phone,
          name: row.name || "",
          company: row.company || "",
          email: row.email || "",
          messageBody: row.messageBody,
          sourceRef: row.sourceRef || "",
          contactId: row.contactId || null,
          rfqId: row.rfqId || null,
          status: row.status,
          skipReason: row.skipReason || "",
        })),
      });
    }
    await tx.campaign.update({
      where: { id: campaignId },
      data: {
        recipientMode: parsed.data.mode,
        recipientFilter: {
          selectedIds: parsed.data.selectedIds || [],
        },
        totalRecipients: built.recipients.length,
        pendingCount: built.pendingCount,
        queuedCount: 0,
        deliveredCount: 0,
        failedCount: 0,
      },
    });
  });

  const recipients = await prisma.campaignRecipient.findMany({
    where: { campaignId },
    take: 500,
  });

  return NextResponse.json({
    count: built.recipients.length,
    pendingCount: built.pendingCount,
    skippedCount: built.skippedCount,
    recipients,
  });
}