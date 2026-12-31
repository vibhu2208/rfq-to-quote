import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findTelemarketingContactForScope, forbiddenJson } from "@/lib/access/guards";
import { telemarketingScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { logTelemarketingTimeline } from "@/lib/telemarketing/timeline";
import { parseTagsJson } from "@/lib/telemarketing/contact-update";
import {
  contactRequiresPhoneOrEmail,
  validateContactNameInput,
  validateEmailInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";
import {
  findTelemarketingContactWithPhoneKey,
  telemarketingDuplicatePhoneMessage,
  telemarketingPhoneDedupKey,
} from "@/lib/telemarketing/contact-phone-dedup";
import {
  fetchTelemarketingContactsListGet,
  telemarketingContactListSelect,
} from "@/lib/telemarketing/contacts-list-query";

const listSelect = telemarketingContactListSelect;

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const {
    items,
    total,
    statusCounts,
    dueReminders,
    skip,
    take,
    hasMore,
  } = await fetchTelemarketingContactsListGet(
    prisma,
    searchParams,
    telemarketingScopeWhere(scope)
  );

  const normalized = items.map((row) => ({
    ...row,
    tags: parseTagsJson(row.tags as unknown),
  }));

  return NextResponse.json({
    items: normalized,
    total,
    statusCounts,
    dueReminders,
    skip,
    take,
    hasMore,
  });
}

const createSchema = z.object({
  contacts: z
    .array(
      z.object({
        name: z.string().optional().default(""),
        company: z.string().optional().default(""),
        role: z.string().optional().default(""),
        phone: z.string().optional().default(""),
        email: z.string().optional().default(""),
        assignedToUserId: z.string().nullable().optional(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const createdIds: string[] = [];
  const created: Array<{
    id: string;
    name: string;
    company: string;
    role: string;
    phone: string;
    email: string;
    source: string;
    callStatus: string;
    tags: string[];
    assignedToUserId: string | null;
    convertedLeadId: string | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    assignedTo: { id: string; name: string; email: string } | null;
    reminders: Array<{ id: string; type: string; dueAt: Date; notes: string }>;
    _count: { reminders: number; calls: number; alternatives: number };
  }> = [];
  const errors: { index: number; error: string }[] = [];
  const batchPhoneKeys = new Set<string>();

  for (let i = 0; i < parsed.data.contacts.length; i++) {
    const row = parsed.data.contacts[i];
    const nameResult = validateContactNameInput(row.name ?? "");
    if (!nameResult.ok) {
      errors.push({ index: i, error: nameResult.error });
      continue;
    }

    const phoneRaw = row.phone.trim();
    const emailRaw = row.email.trim();
    if (!contactRequiresPhoneOrEmail(phoneRaw, emailRaw)) {
      errors.push({ index: i, error: "Phone or email is required" });
      continue;
    }

    let phone = "";
    if (phoneRaw) {
      const phoneResult = validatePhoneInput(phoneRaw);
      if (!phoneResult.ok) {
        errors.push({ index: i, error: phoneResult.error });
        continue;
      }
      phone = phoneResult.value;

      const phoneKey = telemarketingPhoneDedupKey(phone);
      if (phoneKey) {
        if (batchPhoneKeys.has(phoneKey)) {
          const dupErr = "Duplicate phone number in this request";
          errors.push({ index: i, error: dupErr });
          if (parsed.data.contacts.length === 1) {
            return NextResponse.json({ error: dupErr, index: i }, { status: 409 });
          }
          continue;
        }
        const existing = await findTelemarketingContactWithPhoneKey(prisma, phone);
        if (existing) {
          const inScope = await findTelemarketingContactForScope(existing.id, scope);
          const dupErr = inScope
            ? telemarketingDuplicatePhoneMessage(existing.name)
            : "Phone number already in use";
          errors.push({ index: i, error: dupErr });
          if (parsed.data.contacts.length === 1) {
            return NextResponse.json({ error: dupErr, index: i }, { status: 409 });
          }
          continue;
        }
        batchPhoneKeys.add(phoneKey);
      }
    }

    let email = "";
    if (emailRaw) {
      const emailResult = validateEmailInput(emailRaw);
      if (!emailResult.ok) {
        errors.push({ index: i, error: emailResult.error });
        continue;
      }
      email = emailResult.value;
    }

    let assignedToUserId = row.assignedToUserId || null;
    if (!scope.canAssignTelemarketing) {
      if (assignedToUserId && assignedToUserId !== scope.userId) {
        return forbiddenJson("Cannot assign telemarketing contacts to others");
      }
      assignedToUserId = scope.userId;
    }

    const contact = await prisma.telemarketingContact.create({
      data: {
        name: nameResult.value,
        company: row.company || "",
        role: row.role || "",
        phone,
        email,
        source: "MANUAL",
        assignedToUserId,
      },
      select: listSelect,
    });
    createdIds.push(contact.id);
    created.push({
      ...contact,
      tags: parseTagsJson(contact.tags as unknown),
      reminders: [],
    });

    await logTelemarketingTimeline({
      contactId: contact.id,
      type: "CONTACT_CREATED",
      title: "Contact created",
      body: "Added manually",
      actorId: session?.user?.id,
    });
  }

  const createdPayload = created.map((row) => ({
    ...row,
    callStatus: row.callStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    reminders: row.reminders.map((reminder) => ({
      ...reminder,
      dueAt: reminder.dueAt.toISOString(),
    })),
  }));

  return NextResponse.json({ createdIds, created: createdPayload, errors });
}