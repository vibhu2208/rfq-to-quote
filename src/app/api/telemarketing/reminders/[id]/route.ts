import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findTelemarketingContactForScope, notFoundJson } from "@/lib/access/guards";
import { prisma } from "@/lib/prisma";
import { logTelemarketingTimeline } from "@/lib/telemarketing/timeline";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(["PENDING", "DONE", "CANCELLED"]).optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.telemarketingReminder.findUnique({ where: { id } });
  if (!existing) {
    return notFoundJson();
  }
  if (!(await findTelemarketingContactForScope(existing.contactId, scope))) {
    return notFoundJson();
  }

  const reminder = await prisma.telemarketingReminder.update({
    where: { id },
    data: {
      status: parsed.data.status,
      completedAt: parsed.data.status === "DONE" ? new Date() : null,
    },
  });

  if (parsed.data.status === "DONE") {
    await logTelemarketingTimeline({
      contactId: existing.contactId,
      type: "REMINDER_COMPLETED",
      title: "Reminder completed",
      body: existing.notes,
      actorId: session?.user?.id,
    });
  }

  return NextResponse.json({ reminder });
}