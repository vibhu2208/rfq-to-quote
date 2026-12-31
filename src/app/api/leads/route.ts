import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { andWhere, leadScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { findDuplicateLeads } from "@/lib/leads/duplicates";
import { nextLeadNumber } from "@/lib/leads/numbers";
import {
  buildLeadWhere,
  parseLeadFiltersFromSearchParams,
} from "@/lib/leads/filters";
import { leadPhoneZodOptional } from "@/lib/lead-phone";
import { revalidateDashboardStats } from "@/lib/dashboard/stats-cache";
import {
  createRfqWithMessage,
  parseAndUpdateRfq,
  runRfqIntakeSideEffects,
} from "@/lib/rfq";
import { withServerTiming } from "@/lib/server-timing";
import { leadCreateResponseSelect } from "@/lib/leads/create-response-select";
import {
  parseLeadListSort,
  parseLeadListSortDir,
} from "@/lib/leads/sort";
import { leadExpectedValueCreateZod } from "@/lib/leads/expected-value";
import {
  fetchLeadsListGetPage,
  slimLeadListRow,
} from "@/lib/leads/list-page-query";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filters = parseLeadFiltersFromSearchParams(
    searchParams,
    session?.user?.id
  );
  if (searchParams.get("mine") === "1" && session?.user?.id) {
    filters.assignedToUserId = "me";
    filters.mineUserId = session.user.id;
  }
  if (!scope.canViewAllLeads) {
    filters.assignedToUserId = "me";
    filters.mineUserId = scope.userId;
  }

  const take = Math.min(Number(searchParams.get("take") || 100) || 100, 500);
  const skip = Math.max(Number(searchParams.get("skip") || 0) || 0, 0);
  const sort = parseLeadListSort(searchParams.get("sort"));
  const sortDir = parseLeadListSortDir(searchParams.get("dir"));
  const scopeWhere = leadScopeWhere(scope);
  const where = andWhere(buildLeadWhere(filters), scopeWhere);
  const countsOnly = searchParams.get("countsOnly") === "1";
  const includeCounts =
    !countsOnly && searchParams.get("includeCounts") !== "0";

  const intakeBase = andWhere(
    buildLeadWhere({
      ...filters,
      intakeKind: undefined,
      stage: undefined,
      wonOnly: false,
      lostOnly: false,
      hotOnly: false,
    }),
    scopeWhere
  );

  const stageWhere = andWhere(
    buildLeadWhere({
      ...filters,
      stage: undefined,
    }),
    scopeWhere
  );

  const categoryFacetWhere = andWhere(
    buildLeadWhere({
      ...filters,
      category: undefined,
    }),
    scopeWhere
  );

  const {
    items,
    total,
    stageCounts,
    intakeKindCounts,
    categoryOptions,
  } = await fetchLeadsListGetPage({
    prisma,
    where,
    stageWhere,
    intakeBase,
    categoryFacetWhere,
    take,
    skip,
    sort,
    sortDir,
    activeStage: filters.stage,
    includeCounts,
    countsOnly,
    categoryExtra: filters.category,
  });

  if (countsOnly) {
    return NextResponse.json({ stageCounts, intakeKindCounts });
  }

  return NextResponse.json({
    items,
    total,
    stageCounts: includeCounts ? stageCounts : {},
    intakeKindCounts: includeCounts ? intakeKindCounts : {},
    categoryOptions,
    filters,
  });
}

const createSchema = z.object({
  channel: z
    .enum([
      "MANUAL",
      "REFERRAL",
      "API",
      "OTHER",
      "WHATSAPP",
      "EMAIL",
      "WEB_FORM",
      "MARKETPLACE",
      "IMPORT",
    ])
    .optional()
    .default("MANUAL"),
  customerName: z.string().min(1),
  customerCompany: z.string().optional().default(""),
  customerEmail: z.string().optional().default(""),
  customerPhone: leadPhoneZodOptional(),
  subject: z.string().optional().default(""),
  requirement: z.string().min(1),
  category: z.string().optional().default(""),
  priority: z.enum(["HOT", "HIGH", "MEDIUM", "LOW"]).optional().default("MEDIUM"),
  expectedValue: leadExpectedValueCreateZod,
  expectedClosureAt: z.string().optional(),
  referralSource: z.string().optional().default(""),
  assignedToUserId: z.string().optional().nullable(),
  skipDuplicateCheck: z.boolean().optional().default(false),
  /** When true, create even if phone/email matches an existing lead. */
  force: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  const t0 = performance.now();
  const timings = {
    authMs: 0,
    parseBodyMs: 0,
    duplicateMs: 0,
    createMs: 0,
    patchMs: 0,
    totalMs: 0,
  };

  const authT0 = performance.now();
  const { session, error } = await requireSession();
  timings.authMs = performance.now() - authT0;
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bodyT0 = performance.now();
  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  timings.parseBodyMs = performance.now() - bodyT0;
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    const phoneMsg = flat.fieldErrors.customerPhone?.[0];
    return NextResponse.json(
      { error: phoneMsg ?? flat },
      { status: 400 }
    );
  }

  const d = parsed.data;

  const skipDuplicate = d.skipDuplicateCheck || d.force;
  let duplicateMs = 0;
  let leadNumberAllocMs = 0;

  const createBreakdown = {
    sourceRefMs: 0,
    leadNumberMs: 0,
    writeMs: 0,
    activityMs: 0,
    assignMs: 0,
    refetchMs: 0,
  };

  const createParams = {
    channel: d.channel,
    sourceRef: `${d.channel.toLowerCase()}-${Date.now()}`,
    subject: d.subject || `Lead: ${d.requirement.slice(0, 80)}`,
    rawText: d.requirement,
    customerName: d.customerName,
    customerCompany: d.customerCompany,
    customerEmail: d.customerEmail,
    customerPhone: d.customerPhone,
    autoParse: false,
    deferSideEffects: true,
    skipSourceRefDedupe: true,
    returnSelect: d.assignedToUserId
      ? leadCreateResponseSelect
      : { ...leadCreateResponseSelect, assignedTo: undefined },
    timingsSink: createBreakdown,
    category: d.category,
    priority: d.priority,
    referralSource: d.referralSource,
    expectedValue: d.expectedValue ?? null,
    expectedClosureAt: d.expectedClosureAt
      ? new Date(d.expectedClosureAt)
      : null,
    assignedToUserId: scope.canAssignLeads
      ? d.assignedToUserId || null
      : scope.userId,
  };

  const shouldAutoParse = Boolean(
    process.env.OPENROUTER_API_KEY && d.requirement.trim()
  );

  const created = await (async () => {
    const createT0 = performance.now();
    if (!skipDuplicate) {
      const dupT0 = performance.now();
      const txOut = await prisma.$transaction(async (tx) => {
        const leadNoT0 = performance.now();
        const [dupes, leadNumber] = await Promise.all([
          findDuplicateLeads({
            email: d.customerEmail,
            phone: d.customerPhone,
            take: 3,
            client: tx,
            scopeWhere: leadScopeWhere(scope),
          }),
          nextLeadNumber(tx),
        ]);
        leadNumberAllocMs = performance.now() - leadNoT0;
        createBreakdown.leadNumberMs = leadNumberAllocMs;
        if (dupes.length) {
          return { ok: false as const, dupes };
        }
        const row = await createRfqWithMessage({
          ...createParams,
          leadNumber,
          db: tx,
        });
        return { ok: true as const, row };
      });
      duplicateMs = performance.now() - dupT0;
      timings.duplicateMs = duplicateMs;
      if (!txOut.ok) {
        return NextResponse.json(
          {
            error: "Possible duplicate lead",
            duplicate: txOut.dupes[0],
            duplicates: txOut.dupes,
          },
          { status: 409 }
        );
      }
      timings.createMs = performance.now() - createT0;
      return txOut.row;
    }

    timings.duplicateMs = 0;
    const row = await prisma.$transaction(async (tx) => {
      const leadNoT0 = performance.now();
      const leadNumber = await nextLeadNumber(tx);
      leadNumberAllocMs = performance.now() - leadNoT0;
      createBreakdown.leadNumberMs = leadNumberAllocMs;
      return createRfqWithMessage({
        ...createParams,
        leadNumber,
        db: tx,
      });
    });
    timings.createMs = performance.now() - createT0;
    return row;
  })();

  if (created instanceof NextResponse) return created;
  timings.patchMs = 0;

  const leadId = created.id;
  const sideEffectsPayload = {
    rfqId: leadId,
    leadNumber: created.leadNumber,
    channel: d.channel,
    subject: d.subject || `Lead: ${d.requirement.slice(0, 80)}`,
    rawText: d.requirement,
    intakeKind: created.intakeKind,
    junkReason: created.junkReason ?? "",
    assignedToUserId: scope.canAssignLeads
      ? d.assignedToUserId || null
      : scope.userId,
  };

  after(() => {
    if (shouldAutoParse) {
      void parseAndUpdateRfq(leadId).catch((err) => {
        console.warn(
          "[leads:create] background parse failed",
          err instanceof Error ? err.message : err
        );
      });
    }
    void runRfqIntakeSideEffects(sideEffectsPayload).catch((err) => {
      console.warn(
        "[leads:create] deferred intake side effects failed",
        err instanceof Error ? err.message : err
      );
    });
  });

  revalidateDashboardStats();
  timings.totalMs = performance.now() - t0;

  return withServerTiming(
    slimLeadListRow({ ...created, quotes: [], activities: [] }),
    {
    auth: timings.authMs,
    body: timings.parseBodyMs,
    duplicate: timings.duplicateMs,
    create: timings.createMs,
    createSrcRef: createBreakdown.sourceRefMs,
    createLeadNo: leadNumberAllocMs,
    createWrite: createBreakdown.writeMs,
    createActivity: createBreakdown.activityMs,
    createAssign: createBreakdown.assignMs,
    createRefetch: createBreakdown.refetchMs,
    patch: timings.patchMs,
    parse: 0,
    total: timings.totalMs,
  },
    { status: 201 }
  );
}
