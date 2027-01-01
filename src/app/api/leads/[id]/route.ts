import { NextRequest, NextResponse, after } from "next/server";
import { withServerTiming } from "@/lib/server-timing";
import { fetchDrawerLeadDetail } from "@/lib/leads/drawer-detail";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, forbiddenJson, notFoundJson } from "@/lib/access/guards";
import { prisma } from "@/lib/prisma";
import { assignLead } from "@/lib/leads/assignment";
import { logLeadActivity } from "@/lib/leads/activity";
import { listLeadActivities } from "@/lib/leads/activity";
import { enrichLeadActivitiesForDisplay } from "@/lib/leads/enrich-lead-activities";
import { normalizeStoredCustomerIdentity } from "@/lib/email-text";
import { resolveCustomerIdentityFromEmail } from "@/lib/ai/extract-signature-identity";
import { revalidateDashboardStats } from "@/lib/dashboard/stats-cache";
import { leadContactNormPatch } from "@/lib/leads/contact-norm";
import { leadEmailFieldError } from "@/lib/lead-email";
import { leadCustomerNameFieldError } from "@/lib/lead-contact-field-blur";
import { leadPhoneFieldError } from "@/lib/lead-phone";
import { leadPatchActivityTitles } from "@/lib/leads/patch-field-activity";
import { leadExpectedValuePatchZod } from "@/lib/leads/expected-value";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  customerName: z.string().optional(),
  customerCompany: z.string().optional(),
  customerEmail: z.string().optional(),
  customerPhone: z.string().optional(),
  subject: z.string().optional(),
  rawText: z.string().optional(),
  category: z.string().optional(),
  priority: z.enum(["HOT", "HIGH", "MEDIUM", "LOW"]).optional(),
  stageDetail: z.string().optional(),
  expectedValue: leadExpectedValuePatchZod,
  expectedClosureAt: z.string().nullable().optional(),
  referralSource: z.string().optional(),
  assignedToUserId: z.string().nullable().optional(),
  partyId: z.string().nullable().optional(),
  organisationId: z.string().nullable().optional(),
  archived: z.boolean().optional(),
  note: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.customerPhone !== undefined) {
    const err = leadPhoneFieldError(data.customerPhone);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
        path: ["customerPhone"],
      });
    }
  }
  if (data.customerEmail !== undefined) {
    const err = leadEmailFieldError(data.customerEmail);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
        path: ["customerEmail"],
      });
    }
  }
  if (data.customerName !== undefined) {
    const err = leadCustomerNameFieldError(data.customerName);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
        path: ["customerName"],
      });
    }
  }
});

async function getFullLead(id: string) {
  const [lead, activities] = await Promise.all([
    prisma.rfq.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true, email: true } },
      party: {
        include: {
          addresses: true,
          contacts: true,
        },
      },
      quotes: {
        orderBy: { createdAt: "desc" },
        include: {
          proformaInvoices: {
            select: {
              id: true,
              number: true,
              status: true,
              total: true,
              createdAt: true,
            },
          },
          messages: {
            where: { direction: "IN" },
            orderBy: { createdAt: "desc" },
            take: 3,
            select: {
              id: true,
              subject: true,
              body: true,
              intent: true,
              analysis: true,
              createdAt: true,
              fromEmail: true,
            },
          },
        },
      },
      stageHistory: {
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
      },
      followUps: {
        orderBy: { dueAt: "asc" },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
        },
      },
    },
  }),
    listLeadActivities(id, 80),
  ]);

  if (!lead) return null;

  const proformaIds = lead.quotes.flatMap((q) =>
    q.proformaInvoices.map((p) => p.id)
  );
  const invoices = proformaIds.length
    ? await prisma.invoice.findMany({
        where: { proformaInvoiceId: { in: proformaIds } },
        select: {
          id: true,
          number: true,
          status: true,
          total: true,
          createdAt: true,
          proformaInvoiceId: true,
        },
      })
    : [];

  const enrichedActivities = await enrichLeadActivitiesForDisplay(activities);
  return { ...lead, activities: enrichedActivities, invoices };
}

function applyIdentityHeuristicInMemory<
  T extends {
    id: string;
    rawText?: string | null;
    customerName?: string | null;
    customerCompany?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
  },
>(lead: T): T {
  const heuristic = normalizeStoredCustomerIdentity({
    rawText: lead.rawText,
    customerName: lead.customerName,
    customerCompany: lead.customerCompany,
    customerPhone: lead.customerPhone,
    customerEmail: lead.customerEmail,
  });

  const next = {
    customerName: heuristic.customerName,
    customerCompany: heuristic.customerCompany,
    customerPhone: heuristic.customerPhone,
    customerEmail: heuristic.customerEmail,
  };

  const needsRemote = !next.customerCompany.trim() || !next.customerPhone.trim();
  if (needsRemote) scheduleIdentityRepair({ ...lead, ...next });

  const changed =
    next.customerName !== String(lead.customerName || "").trim() ||
    next.customerCompany !== String(lead.customerCompany || "").trim() ||
    next.customerPhone !== String(lead.customerPhone || "").trim() ||
    next.customerEmail !== String(lead.customerEmail || "").trim();

  if (!changed) return lead;
  return { ...lead, ...next };
}

async function repairCustomerIdentityFromBody<
  T extends {
    id: string;
    rawText?: string | null;
    customerName?: string | null;
    customerCompany?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
  },
>(lead: T): Promise<T> {
  const withHeuristic = applyIdentityHeuristicInMemory(lead);
  const changed =
    withHeuristic.customerName !== String(lead.customerName || "").trim() ||
    withHeuristic.customerCompany !== String(lead.customerCompany || "").trim() ||
    withHeuristic.customerPhone !== String(lead.customerPhone || "").trim() ||
    withHeuristic.customerEmail !== String(lead.customerEmail || "").trim();

  if (!changed) return lead;

  await prisma.rfq.update({
    where: { id: lead.id },
    data: {
      customerName: String(withHeuristic.customerName ?? "").trim(),
      customerCompany: String(withHeuristic.customerCompany ?? "").trim(),
      customerPhone: String(withHeuristic.customerPhone ?? "").trim(),
      customerEmail: String(withHeuristic.customerEmail ?? "").trim(),
    },
  });

  return withHeuristic;
}

const IDENTITY_FIELDS = [
  "customerName",
  "customerCompany",
  "customerPhone",
  "customerEmail",
] as const;

/** One Gemini attempt per lead per process. An empty result is not retried on every GET. */
const identityRepairAttempted = new Set<string>();

function scheduleIdentityRepair(snapshot: {
  id: string;
  rawText?: string | null;
  customerName?: string | null;
  customerCompany?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
}) {
  if (identityRepairAttempted.has(snapshot.id)) return;
  identityRepairAttempted.add(snapshot.id);
  after(async () => {
    try {
      await backfillIdentityWithGemini(snapshot);
    } catch (err) {
      identityRepairAttempted.delete(snapshot.id);
      console.warn(
        "[lead-identity] background repair failed",
        err instanceof Error ? err.message : err
      );
    }
  });
}

async function backfillIdentityWithGemini(lead: {
  id: string;
  rawText?: string | null;
  customerName?: string | null;
  customerCompany?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
}) {
  const resolved = await resolveCustomerIdentityFromEmail(
    lead.rawText || "",
    String(lead.customerName || ""),
    String(lead.customerEmail || "")
  );
  const current = await prisma.rfq.findUnique({
    where: { id: lead.id },
    select: {
      customerName: true,
      customerCompany: true,
      customerPhone: true,
      customerEmail: true,
    },
  });
  if (!current) return;

  const data: Partial<Record<(typeof IDENTITY_FIELDS)[number], string>> = {};
  for (const field of IDENTITY_FIELDS) {
    const proposed = String(resolved[field] || "").trim();
    const now = String(current[field] || "").trim();
    const seen = String(lead[field] || "").trim();
    // Skip a field someone edited after this page loaded.
    if (!proposed || proposed === now || now !== seen) continue;
    data[field] = proposed;
  }
  if (Object.keys(data).length === 0) return;
  await prisma.rfq.update({ where: { id: lead.id }, data });
}

export async function GET(req: NextRequest, { params }: Params) {
  const started = performance.now();
  const authStarted = performance.now();
  const { session, error } = await requireSession();
  const authMs = performance.now() - authStarted;
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const view = req.nextUrl.searchParams.get("view");

  let dbMs = 0;

  if (view === "drawer") {
    const drawer = await fetchDrawerLeadDetail(id);
    dbMs = drawer.dbMs;
    if (!drawer.lead) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const json = applyIdentityHeuristicInMemory(drawer.lead);
    const totalMs = performance.now() - started;
    return withServerTiming(json, { auth: authMs, db: dbMs, total: totalMs });
  }

  const dbStarted = performance.now();
  const payload = await getFullLead(id);
  dbMs = performance.now() - dbStarted;
  if (!payload) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const json = await repairCustomerIdentityFromBody(payload);
  const totalMs = performance.now() - started;
  return withServerTiming(json, { auth: authMs, db: dbMs, total: totalMs });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    const phoneMsg = flat.fieldErrors.customerPhone?.[0];
    const emailMsg = flat.fieldErrors.customerEmail?.[0];
    const customerNameMsg = flat.fieldErrors.customerName?.[0];
    const expectedValueMsg = flat.fieldErrors.expectedValue?.[0];
    if (phoneMsg || emailMsg || customerNameMsg || expectedValueMsg) {
      return NextResponse.json(
        {
          error:
            phoneMsg ?? emailMsg ?? customerNameMsg ?? expectedValueMsg,
          fieldErrors: flat.fieldErrors,
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: flat }, { status: 400 });
  }

  const d = parsed.data;
  const assignmentOnly =
    d.assignedToUserId !== undefined &&
    Object.keys(d).every((key) => key === "assignedToUserId");

  if (assignmentOnly) {
    if (!scope.canAssignLeads) return forbiddenJson("You cannot reassign leads");
    const assigned = await assignLead({
      rfqId: id,
      toUserId: d.assignedToUserId ?? null,
      actorId: session?.user?.id,
      reason: "Manual assignment",
    });
    revalidateDashboardStats();
    return NextResponse.json({
      id,
      assignedToUserId: assigned.assignedToUserId,
      assignedTo: assigned.assignedTo,
    });
  }

  const existing = await prisma.rfq.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (d.assignedToUserId !== undefined) {
    if (!scope.canAssignLeads) return forbiddenJson("You cannot reassign leads");
    await assignLead({
      rfqId: id,
      toUserId: d.assignedToUserId,
      actorId: session?.user?.id,
      reason: "Manual assignment",
    });
  }

  const updated = await prisma.rfq.update({
    where: { id },
    data: {
      ...(d.customerName !== undefined
        ? { customerName: d.customerName.trim() }
        : {}),
      ...(d.customerCompany !== undefined
        ? { customerCompany: d.customerCompany }
        : {}),
      ...(d.customerEmail !== undefined ? { customerEmail: d.customerEmail } : {}),
      ...(d.customerPhone !== undefined ? { customerPhone: d.customerPhone } : {}),
      ...leadContactNormPatch({
        customerEmail: d.customerEmail,
        customerPhone: d.customerPhone,
      }),
      ...(d.subject !== undefined ? { subject: d.subject } : {}),
      ...(d.rawText !== undefined ? { rawText: d.rawText } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.priority !== undefined ? { priority: d.priority } : {}),
      ...(d.stageDetail !== undefined ? { stageDetail: d.stageDetail } : {}),
      ...(d.expectedValue !== undefined
        ? { expectedValue: d.expectedValue }
        : {}),
      ...(d.expectedClosureAt !== undefined
        ? {
            expectedClosureAt: d.expectedClosureAt
              ? new Date(d.expectedClosureAt)
              : null,
          }
        : {}),
      ...(d.referralSource !== undefined
        ? { referralSource: d.referralSource }
        : {}),
      ...(d.partyId !== undefined ? { partyId: d.partyId } : {}),
      ...(d.organisationId !== undefined
        ? { organisationId: d.organisationId }
        : {}),
      ...(d.archived !== undefined
        ? { archivedAt: d.archived ? new Date() : null }
        : {}),
    },
    include: {
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });

  if (d.note?.trim()) {
    await logLeadActivity({
      rfqId: id,
      type: "NOTE",
      title: "Note added",
      body: d.note.trim(),
      actorId: session?.user?.id,
    });
  }

  const activityTitles = leadPatchActivityTitles(existing, {
    customerName:
      d.customerName !== undefined ? d.customerName.trim() : undefined,
    customerPhone: d.customerPhone,
    customerEmail: d.customerEmail,
    rawText: d.rawText,
  });
  const loggedActivities = await Promise.all(
    activityTitles.map((title) =>
      logLeadActivity({
        rfqId: id,
        type: "OTHER",
        title,
        actorId: session?.user?.id,
      })
    )
  );

  revalidateDashboardStats();
  return NextResponse.json({
    ...updated,
    loggedActivities: loggedActivities.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();

  const existing = await prisma.rfq.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const updated = await prisma.rfq.update({
    where: { id },
    data: { archivedAt: new Date() },
  });

  await logLeadActivity({
    rfqId: id,
    type: "OTHER",
    title: "Lead archived",
    actorId: session?.user?.id,
  });

  revalidateDashboardStats();
  return NextResponse.json(updated);
}
