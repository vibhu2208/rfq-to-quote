import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope, type AccessScope } from "@/lib/access/scope";
import { findCampaignForScope, forbiddenJson, notFoundJson } from "@/lib/access/guards";
import { leadScopeWhere, telemarketingScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { launchCampaign } from "@/lib/campaigns/launch";
import { NO_PROVIDER_SKIP_REASON } from "@/lib/campaigns/channel";

async function scopeLaunchRecipients<
  T extends { contactId: string | null; rfqId: string | null },
>(recipients: T[], scope: AccessScope): Promise<T[]> {
  const contactIds = [
    ...new Set(
      recipients.map((row) => row.contactId).filter((value): value is string => Boolean(value))
    ),
  ];
  const rfqIds = [
    ...new Set(
      recipients.map((row) => row.rfqId).filter((value): value is string => Boolean(value))
    ),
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

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await findCampaignForScope(id, scope))) return notFoundJson();

  if (!scope.canAssignTelemarketing) {
    const recipients = await prisma.campaignRecipient.findMany({
      where: { campaignId: id },
      select: { contactId: true, rfqId: true },
    });
    const contactIds = [
      ...new Set(
        recipients.map((row) => row.contactId).filter((value): value is string => Boolean(value))
      ),
    ];
    const rfqIds = [
      ...new Set(
        recipients.map((row) => row.rfqId).filter((value): value is string => Boolean(value))
      ),
    ];
    const [otherContacts, otherLeads] = await Promise.all([
      contactIds.length
        ? prisma.telemarketingContact.count({
            where: {
              id: { in: contactIds },
              NOT: { assignedToUserId: scope.userId },
            },
          })
        : Promise.resolve(0),
      rfqIds.length
        ? prisma.rfq.count({
            where: {
              id: { in: rfqIds },
              NOT: { assignedToUserId: scope.userId },
            },
          })
        : Promise.resolve(0),
    ]);
    if (otherContacts + otherLeads > 0) {
      return forbiddenJson("Cannot assign campaign recipients to others");
    }
  }

  try {
    const campaign = await launchCampaign(id);
    return NextResponse.json({
      campaign: campaign
        ? {
            ...campaign,
            recipients: await scopeLaunchRecipients(campaign.recipients, scope),
          }
        : campaign,
      providerConnected: false,
      notice: NO_PROVIDER_SKIP_REASON,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Launch failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}