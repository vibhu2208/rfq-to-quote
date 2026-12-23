import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/api";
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
  applyTelemarketingTextSearch,
  buildTelemarketingListWhere,
  parseRemindersDueBefore,
} from "@/lib/telemarketing/list-query";

const listSelect = {
  id: true,
  name: true,
  company: true,
  role: true,
  phone: true,
  email: true,
  source: true,
  callStatus: true,
  tags: true,
  assignedToUserId: true,
  convertedLeadId: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  assignedTo: { select: { id: true, name: true, email: true } },
  _count: { select: { reminders: true, calls: true, alternatives: true } },
};

export async function GET(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  let where = buildTelemarketingListWhere(searchParams);
  const q = searchParams.get("q")?.trim();
  if (q) {
    where = await applyTelemarketingTextSearch(prisma, where, q);
  }
  const take = Math.min(Number(searchParams.get("take") || 50) || 50, 200);
  const skip = Math.max(Number(searchParams.get("skip") || 0) || 0, 0);
  const sort = searchParams.get("sort") === "asc" ? "asc" : "desc";
  const sortByRaw = searchParams.get("sortBy") || "createdAt";
  const sortBy =
    sortByRaw === "company" || sortByRaw === "name" || sortByRaw === "callStatus"
      ? sortByRaw
      : "createdAt";
  const orderBy: Prisma.TelemarketingContactOrderByWithRelationInput[] =
    sortBy === "company"
      ? [{ company: sort }, { id: sort }]
      : sortBy === "name"
        ? [{ name: sort }, { id: sort }]
        : sortBy === "callStatus"
          ? [{ callStatus: sort }, { id: sort }]
          : [{ createdAt: sort }, { id: sort }];

  let countsWhere = buildTelemarketingListWhere(searchParams, { omitCallStatus: true });
  if (q) {
    countsWhere = await applyTelemarketingTextSearch(prisma, countsWhere, q);
  }

  const [items, total, statusGroups, dueReminders] = await Promise.all([
    prisma.telemarketingContact.findMany({
      where,
      orderBy,
      take,
      skip,
      select: {
        ...listSelect,
        reminders: {
          where: {
            status: "PENDING",
            dueAt: {
              lte: parseRemindersDueBefore(searchParams.get("remindersDueBefore"), new Date()),
            },
          },
          take: 3,
          orderBy: { dueAt: "asc" },
          select: { id: true, type: true, dueAt: true, notes: true },
        },
      },
    }),
    prisma.telemarketingContact.count({ where }),
    prisma.telemarketingContact.groupBy({
      by: ["callStatus"],
      where: countsWhere,
      _count: { _all: true },
    }),
    prisma.telemarketingReminder.findMany({
      where: {
        status: "PENDING",
        dueAt: { lte: new Date() },
        contact: { archivedAt: null },
      },
      take: 20,
      orderBy: { dueAt: "asc" },
      include: {
        contact: { select: { id: true, name: true, company: true, phone: true } },
        assignedTo: { select: { id: true, name: true } },
      },
    }),
  ]);

  const statusCounts: Record<string, number> = { ALL: 0 };
  for (const row of statusGroups) {
    statusCounts[row.callStatus] = row._count._all;
    statusCounts.ALL += row._count._all;
  }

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
    hasMore: skip + items.length < total,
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
          const dupErr = telemarketingDuplicatePhoneMessage(existing.name);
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

    const contact = await prisma.telemarketingContact.create({
      data: {
        name: nameResult.value,
        company: row.company || "",
        role: row.role || "",
        phone,
        email,
        source: "MANUAL",
        assignedToUserId: row.assignedToUserId || null,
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