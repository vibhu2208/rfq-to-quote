import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findTelemarketingContactForScope, notFoundJson } from "@/lib/access/guards";
import { prisma } from "@/lib/prisma";
import { moveContactToLead } from "@/lib/telemarketing/move-to-lead";
import { logTelemarketingTimeline } from "@/lib/telemarketing/timeline";
import { TELEMARKETING_CALL_STATUS_LABELS } from "@/lib/telemarketing/constants";
import {
  buildCallLoggedTimelineBody,
  formatFollowUpTimelineBody,
  validateFutureDateTime,
} from "@/lib/telemarketing/datetime";
import { buildStatusChangeBody } from "@/lib/telemarketing/contact-update";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({
  status: z.enum([
    "CONNECTED",
    "CALL_BACK_REQUESTED",
    "COULDNT_CONNECT",
    "NOT_INTERESTED",
    "MOVE_TO_LEAD",
  ]),
  note: z.string().min(1),
  followUpAt: z.string().datetime().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await findTelemarketingContactForScope(id, scope))) return notFoundJson();

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const contact = await prisma.telemarketingContact.findUnique({ where: { id } });
  if (!contact) {
    return notFoundJson();
  }

  const followUpAt = parsed.data.followUpAt ? new Date(parsed.data.followUpAt) : null;
  if (followUpAt) {
    const followUpError = validateFutureDateTime(followUpAt);
    if (followUpError) {
      return NextResponse.json({ error: followUpError }, { status: 400 });
    }
  }

  const call = await prisma.telemarketingCall.create({
    data: {
      contactId: id,
      status: parsed.data.status,
      note: parsed.data.note,
      followUpAt,
      actorId: session?.user?.id || null,
    },
  });

  await prisma.telemarketingContact.update({
    where: { id },
    data: { callStatus: parsed.data.status },
  });

  const label = TELEMARKETING_CALL_STATUS_LABELS[parsed.data.status];
  await logTelemarketingTimeline({
    contactId: id,
    type: "CALL_LOGGED",
    title: "Call logged",
    body: buildCallLoggedTimelineBody(parsed.data.status, parsed.data.note),
    actorId: session?.user?.id,
    meta: { callId: call.id, status: parsed.data.status, note: parsed.data.note },
  });

  if (parsed.data.status !== contact.callStatus) {
    await logTelemarketingTimeline({
      contactId: id,
      type: "STATUS_CHANGED",
      title: "Status changed",
      body: buildStatusChangeBody(contact.callStatus, parsed.data.status),
      actorId: session?.user?.id,
    });
  }

  let lead: { id: string; leadNumber: string } | null = null;
  if (parsed.data.status === "MOVE_TO_LEAD") {
    const rfq = await moveContactToLead({
      contact,
      actorId: session?.user?.id,
      callNote: parsed.data.note,
    });
    lead = { id: rfq.id, leadNumber: rfq.leadNumber };
  }

  if (followUpAt) {
    await prisma.telemarketingReminder.create({
      data: {
        contactId: id,
        type: "CALL",
        dueAt: followUpAt,
        notes: `Follow-up after call: ${label}`,
        assignedToUserId: contact.assignedToUserId,
        createdById: session?.user?.id || null,
      },
    });
    await logTelemarketingTimeline({
      contactId: id,
      type: "REMINDER_CREATED",
      title: "Follow-up scheduled",
      body: formatFollowUpTimelineBody(followUpAt),
      actorId: session?.user?.id,
    });
  }

  return NextResponse.json({ call, lead });
}