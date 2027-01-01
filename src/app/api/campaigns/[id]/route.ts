import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/api";
import { getAccessScope, type AccessScope } from "@/lib/access/scope";
import { findCampaignForScope, notFoundJson } from "@/lib/access/guards";
import {
  campaignScopeWhere,
  leadScopeWhere,
  telemarketingScopeWhere,
} from "@/lib/access/where";
import { resolvePatchScheduledAt } from "@/lib/campaigns/campaign-scheduled-at";
import { prisma } from "@/lib/prisma";
import { CAMPAIGN_NAME_MAX_LENGTH } from "@/lib/campaigns/campaign-name";

type Params = { params: Promise<{ id: string }> };

const campaignDetailInclude = {
  createdBy: { select: { id: true, name: true, email: true } },
  recipients: {
    orderBy: { createdAt: "asc" as const },
    take: 500,
  },
};

async function scopeCampaignRecipients<
  T extends { contactId: string | null; rfqId: string | null },
>(recipients: T[], scope: AccessScope): Promise<T[]> {
  const contactIds = [
    ...new Set(recipients.map((row) => row.contactId).filter((id): id is string => Boolean(id))),
  ];
  const rfqIds = [
    ...new Set(recipients.map((row) => row.rfqId).filter((id): id is string => Boolean(id))),
  ];
  const [contacts, leads] = await Promise.all([
    contactIds.length
      ? prisma.telemarketingContact.findMany({
          where: { id: { in: contactIds }, ...telemarketingScopeWhere(scope) },
          select: { id: true },
        })
      : Promise.resolve([] as Array<{ id: string }>),
    rfqIds.length
      ? prisma.rfq.findMany({
          where: { id: { in: rfqIds }, ...leadScopeWhere(scope) },
          select: { id: true },
        })
      : Promise.resolve([] as Array<{ id: string }>),
  ]);
  const visibleContacts = new Set(contacts.map((row) => row.id));
  const visibleLeads = new Set(leads.map((row) => row.id));
  return recipients.filter((row) => {
    if (row.contactId) return visibleContacts.has(row.contactId);
    if (row.rfqId) return visibleLeads.has(row.rfqId);
    return true;
  });
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const campaign = await prisma.campaign.findFirst({
    where: { id, ...campaignScopeWhere(scope) },
    include: campaignDetailInclude,
  });

  if (!campaign) {
    return notFoundJson();
  }

  return NextResponse.json({
    campaign: {
      ...campaign,
      recipients: await scopeCampaignRecipients(campaign.recipients, scope),
    },
  });
}

const patchSchema = z.object({
  name: z.string().min(1).max(CAMPAIGN_NAME_MAX_LENGTH).optional(),
  messageBody: z.string().min(1).optional(),
  launchMode: z.enum(["INSTANT", "SCHEDULED"]).optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  recipientMode: z.enum(["TELEMARKETING", "LEADS", "CSV"]).optional(),
  recipientFilter: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(["DRAFT", "SCHEDULED", "CANCELLED", "PAUSED"]).optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  if (!(await findCampaignForScope(id, scope))) return notFoundJson();
  const existing = await prisma.campaign.findUnique({ where: { id } });
  if (!existing) {
    return notFoundJson();
  }
  if (!["DRAFT", "SCHEDULED", "PAUSED"].includes(existing.status)) {
    return NextResponse.json(
      { error: "Only draft or scheduled campaigns can be edited" },
      { status: 400 }
    );
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existingLaunchMode =
    existing.launchMode === "SCHEDULED" ? "SCHEDULED" : "INSTANT";
  const scheduled = resolvePatchScheduledAt({
    existingLaunchMode,
    patchLaunchMode: parsed.data.launchMode,
    patchScheduledAt: parsed.data.scheduledAt,
  });
  if (scheduled.error) {
    return NextResponse.json({ error: scheduled.error }, { status: 400 });
  }

  const data: Prisma.CampaignUpdateInput = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.messageBody !== undefined) {
    data.messageBody = parsed.data.messageBody;
  }
  if (parsed.data.launchMode !== undefined) data.launchMode = parsed.data.launchMode;
  if (scheduled.scheduledAt !== undefined) data.scheduledAt = scheduled.scheduledAt;
  if (parsed.data.recipientMode !== undefined) {
    data.recipientMode = parsed.data.recipientMode;
  }
  if (parsed.data.recipientFilter !== undefined) {
    data.recipientFilter = parsed.data.recipientFilter as Prisma.InputJsonValue;
  }
  if (parsed.data.status !== undefined) data.status = parsed.data.status;

  const campaign = await prisma.campaign.update({
    where: { id },
    data,
    include: campaignDetailInclude,
  });

  return NextResponse.json({
    campaign: {
      ...campaign,
      recipients: await scopeCampaignRecipients(campaign.recipients, scope),
    },
  });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  if (!(await findCampaignForScope(id, scope))) return notFoundJson();
  const existing = await prisma.campaign.findUnique({ where: { id } });
  if (!existing) {
    return notFoundJson();
  }
  if (existing.status !== "DRAFT") {
    return NextResponse.json({ error: "Only drafts can be deleted" }, { status: 400 });
  }

  await prisma.campaign.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
