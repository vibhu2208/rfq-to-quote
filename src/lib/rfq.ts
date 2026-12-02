import {
  Prisma,
  type LeadIntakeKind,
  type LeadPriority,
  type LeadStage,
  type RfqChannel,
  type RfqStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseRfqWithAi, statusFromConfidence } from "@/lib/ai/parse-rfq";
import { parseRfqHeuristic } from "@/lib/heuristic-parse-rfq";
import { finalizeParsedItemsForRfq } from "@/lib/rfq-items";
import { resolveProductCategory } from "@/lib/categories";
import { normalizeParsedItemCategories } from "@/lib/categories";
import { applyAssignmentRules } from "@/lib/leads/assignment";
import { logLeadActivity } from "@/lib/leads/activity";
import { leadContactNormFields } from "@/lib/leads/contact-norm";
import { DEFAULT_SLA_HOURS } from "@/lib/leads/constants";
import { nextLeadNumber, type LeadNumberClient } from "@/lib/leads/numbers";
import { addHours } from "@/lib/leads/stage";
import { userFacingParseError } from "@/lib/fetch-error";
import {
  preserveProductSelectionsOnReparse,
  retainLeadParsedCategory,
} from "@/lib/rfq-reparse";

function itemLineFingerprint(items: unknown[]): string {
  return items
    .map((row, index) => {
      if (!row || typeof row !== "object") return `${index + 1}:`;
      const item = row as { description?: unknown; quantity?: unknown; unit?: unknown };
      const description = String(item.description || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const quantity = Number(item.quantity) || 1;
      const unit = String(item.unit || "pcs").trim().toLowerCase();
      return `${index + 1}:${description}|${quantity}|${unit}`;
    })
    .join("\n");
}

function nextStatusAfterParse(
  current: RfqStatus,
  fromConfidence: "PARSED" | "NEEDS_REVIEW"
): RfqStatus {
  // Never downgrade terminal workflow states on a re-parse.
  if (current === "QUOTED" || current === "CLOSED") return current;
  return fromConfidence;
}

export type AttachmentMeta = {
  name: string;
  url?: string;
  contentType?: string;
};

export type CreateRfqInput = {
  channel: RfqChannel;
  /** Pre-allocated lead number (skips nextLeadNumber when set). */
  leadNumber?: string;
  sourceRef?: string;
  subject?: string;
  rawText: string;
  rawAttachments?: AttachmentMeta[];
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerCompany?: string;
  /** Run OpenRouter parse immediately (default true when key present) */
  autoParse?: boolean;
  /** Junk/skipped mail kept for review; defaults to REQUIREMENT */
  intakeKind?: LeadIntakeKind;
  junkReason?: string;
  category?: string;
  priority?: LeadPriority;
  referralSource?: string;
  expectedValue?: number | null;
  expectedClosureAt?: Date | null;
  assignedToUserId?: string | null;
  /** Defer activity log + assignment to the route-level after() (manual POST /api/leads). */
  deferSideEffects?: boolean;
  /** Skip sourceRef dedupe (manual intake uses unique refs). */
  skipSourceRefDedupe?: boolean;
  /** Prisma select for the create response (avoids a follow-up fetch). */
  returnSelect?: Prisma.RfqSelect;
  /** Filled with create-phase Server-Timing breakdown when provided. */
  timingsSink?: CreateRfqTimingsSink;
  /** Optional transaction client — keeps lead number + nested create on one DB connection. */
  db?: LeadNumberClient;
};

export type CreateRfqTimingsSink = {
  sourceRefMs: number;
  leadNumberMs: number;
  writeMs: number;
  activityMs: number;
  assignMs: number;
  refetchMs: number;
};

function marketplaceFromEmail(from: string): boolean {
  const lower = from.toLowerCase();
  return (
    lower.includes("indiamart.com") ||
    lower.includes("tradeindia.com") ||
    lower.includes("leads@") ||
    lower.includes("@marketplace")
  );
}

export function resolveEmailChannel(fromEmail: string): RfqChannel {
  return marketplaceFromEmail(fromEmail) ? "MARKETPLACE" : "EMAIL";
}

export async function runRfqIntakeSideEffects(input: {
  rfqId: string;
  leadNumber: string;
  channel: RfqChannel;
  subject?: string;
  rawText: string;
  intakeKind: LeadIntakeKind;
  junkReason?: string;
  assignedToUserId?: string | null;
}) {
  const isJunk = input.intakeKind === "JUNK" || input.intakeKind === "SKIPPED";
  const junkReason = (input.junkReason || "").trim();

  await logLeadActivity({
    rfqId: input.rfqId,
    type: isJunk ? "OTHER" : "LEAD_CREATED",
    title: isJunk
      ? `${input.intakeKind === "JUNK" ? "Junk" : "Skipped"} mail stored for review`
      : `Lead ${input.leadNumber} created`,
    body: input.subject || input.rawText.slice(0, 200),
    meta: { channel: input.channel, intakeKind: input.intakeKind, junkReason },
  });

  if (!isJunk && !input.assignedToUserId) {
    try {
      await applyAssignmentRules({ rfqId: input.rfqId });
    } catch (err) {
      console.warn(
        "[rfq:intake] assignment rules failed",
        err instanceof Error ? err.message : err
      );
    }
  }
}

export async function createRfqWithMessage(input: CreateRfqInput) {
  const db = input.db ?? prisma;
  const intakeKind: LeadIntakeKind = input.intakeKind || "REQUIREMENT";
  const isJunk = intakeKind === "JUNK" || intakeKind === "SKIPPED";
  const autoParse =
    input.autoParse ??
    (!isJunk && Boolean(process.env.OPENROUTER_API_KEY));

  // Deduplicate by sourceRef (email Message-ID / webhook id)
  const sourceRefT0 = performance.now();
  if (input.sourceRef && !input.skipSourceRefDedupe) {
    const existing = await db.rfq.findFirst({
      where: { sourceRef: input.sourceRef },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (input.timingsSink) {
      input.timingsSink.sourceRefMs = performance.now() - sourceRefT0;
    }
    if (existing) return existing;
  } else if (input.timingsSink) {
    input.timingsSink.sourceRefMs = performance.now() - sourceRefT0;
  }

  const leadNumberPreset = input.leadNumber?.trim();
  let leadNumber = leadNumberPreset || "";
  if (input.timingsSink) {
    input.timingsSink.leadNumberMs = 0;
  }
  if (!leadNumber) {
    const leadNumberT0 = performance.now();
    leadNumber = await nextLeadNumber(db);
    if (input.timingsSink) {
      input.timingsSink.leadNumberMs = performance.now() - leadNumberT0;
    }
  }
  const now = new Date();
  const junkReason = (input.junkReason || "").trim();

  const priority = input.priority ?? (isJunk ? "LOW" : "MEDIUM");

  const createData = {
    channel: input.channel,
    sourceRef: input.sourceRef || "",
    subject: input.subject || "",
    rawText: input.rawText,
    rawAttachments: (input.rawAttachments || []) as Prisma.InputJsonValue,
    customerName: input.customerName || "",
    customerPhone: input.customerPhone || "",
    customerEmail: input.customerEmail || "",
    ...leadContactNormFields({
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
    }),
    customerCompany: input.customerCompany || "",
    status: (isJunk ? "CLOSED" : "NEW") as RfqStatus,
    leadNumber,
    leadStage: (isJunk ? "DISQUALIFIED" : "NEW_LEAD") as LeadStage,
    priority,
    category: input.category ?? "",
    referralSource: input.referralSource ?? "",
    expectedValue: input.expectedValue ?? null,
    expectedClosureAt: input.expectedClosureAt ?? null,
    assignedToUserId: input.assignedToUserId ?? null,
    intakeKind,
    junkReason,
    disqualifyReason: isJunk
      ? junkReason ||
        (intakeKind === "JUNK"
          ? "Junk / promotional mail"
          : "Skipped — not a clear requirement")
      : "",
    slaDueAt: isJunk ? null : addHours(now, DEFAULT_SLA_HOURS),
    messages: {
      create: {
        direction: "IN" as const,
        channel: input.channel,
        body: input.rawText,
        meta: {
          subject: input.subject || "",
          sourceRef: input.sourceRef || "",
          intakeKind,
          junkReason,
        },
      },
    },
    stageHistory: {
      create: {
        fromStage: null,
        toStage: (isJunk ? "DISQUALIFIED" : "NEW_LEAD") as LeadStage,
        reason: isJunk
          ? junkReason || "Stored for junk review"
          : "Lead created",
      },
    },
  };

  const writeT0 = performance.now();
  const created = input.returnSelect
    ? await db.rfq.create({
        data: createData,
        select: input.returnSelect,
      })
    : await db.rfq.create({
        data: createData,
        include: { messages: true },
      });
  if (input.timingsSink) {
    input.timingsSink.writeMs = performance.now() - writeT0;
  }

  const rfqId = (created as { id: string }).id;

  let result: typeof created = created;

  if (input.deferSideEffects) {
    if (input.timingsSink) {
      input.timingsSink.activityMs = 0;
      input.timingsSink.assignMs = 0;
      input.timingsSink.refetchMs = 0;
    }
  } else {
    const activityT0 = performance.now();
    await logLeadActivity({
      rfqId,
      type: isJunk ? "OTHER" : "LEAD_CREATED",
      title: isJunk
        ? `${intakeKind === "JUNK" ? "Junk" : "Skipped"} mail stored for review`
        : `Lead ${leadNumber} created`,
      body: input.subject || input.rawText.slice(0, 200),
      meta: { channel: input.channel, intakeKind, junkReason },
    });
    if (input.timingsSink) {
      input.timingsSink.activityMs = performance.now() - activityT0;
    }
  }

  if (input.deferSideEffects) {
    return created;
  }

  if (!isJunk && !input.assignedToUserId) {
    const assignT0 = performance.now();
    try {
      const assigned = await applyAssignmentRules({ rfqId });
      if (input.timingsSink) {
        input.timingsSink.assignMs = performance.now() - assignT0;
      }
      if (
        assigned.assignedToUserId &&
        input.returnSelect
      ) {
        const refetchT0 = performance.now();
        result = await prisma.rfq.findUniqueOrThrow({
          where: { id: rfqId },
          select: input.returnSelect,
        });
        if (input.timingsSink) {
          input.timingsSink.refetchMs = performance.now() - refetchT0;
        }
      } else if (input.timingsSink) {
        input.timingsSink.refetchMs = 0;
      }
    } catch (err) {
      if (input.timingsSink) {
        input.timingsSink.assignMs = performance.now() - assignT0;
        input.timingsSink.refetchMs = 0;
      }
      console.warn(
        "[rfq:create] assignment rules failed",
        err instanceof Error ? err.message : err
      );
    }
  } else if (input.timingsSink) {
    input.timingsSink.assignMs = 0;
    input.timingsSink.refetchMs = 0;
  }

  if (autoParse && input.rawText.trim()) {
    try {
      return await parseAndUpdateRfq(rfqId);
    } catch {
      const heuristic = parseRfqHeuristic(input.rawText, input.subject);
      const normalized = normalizeParsedItemCategories(
        heuristic.items.map((item, index) => ({
          description:
            typeof item.description === "string"
              ? item.description
              : `Item ${index + 1}`,
          brand: item.brand,
          quantity: item.quantity ?? 1,
          unit: item.unit ?? "pcs",
          category: item.category,
        })),
        heuristic.productCategory
      );
      const fallbackNote =
        normalized.items.length >= 2
          ? null
          : "AI parsing is temporarily unavailable. Used heuristic fallback — use Re-parse when AI is available.";
      return prisma.rfq.update({
        where: { id: rfqId },
        data: {
          parsedCategory: normalized.productCategory,
          parsedSpecs: {
            ...heuristic.specs,
            items: normalized.items,
            _meta: {
              language: heuristic.language,
              summary: heuristic.summary,
              itemCount: normalized.items.length,
            },
          } as Prisma.InputJsonValue,
          parseConfidence: heuristic.confidence,
          parseError: fallbackNote,
          status: "NEEDS_REVIEW",
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    }
  }

  if (input.returnSelect) {
    return result;
  }

  return prisma.rfq.findUniqueOrThrow({
    where: { id: rfqId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

export async function parseAndUpdateRfq(rfqId: string) {
  const rfq = await prisma.rfq.findUniqueOrThrow({ where: { id: rfqId } });
  let result;
  let parseNote: string | null = null;
  // parseNote stays null when AI parse succeeds (clears a prior banner).
  try {
    result = await parseRfqWithAi(rfq.rawText, rfq.subject);
  } catch (aiErr) {
    result = parseRfqHeuristic(rfq.rawText, rfq.subject);
    const fallbackCount = result.items?.length ?? 0;
    if (fallbackCount >= 2) {
      parseNote = null;
    } else {
      parseNote =
        "AI parsing is temporarily unavailable. Used heuristic fallback — use Re-parse when AI is available.";
    }
    void aiErr;
  }
  const status = nextStatusAfterParse(
    rfq.status,
    statusFromConfidence(result.confidence)
  );

  const existing =
    rfq.parsedSpecs && typeof rfq.parsedSpecs === "object"
      ? (rfq.parsedSpecs as Record<string, unknown>)
      : {};
  const existingMeta =
    existing._meta && typeof existing._meta === "object"
      ? (existing._meta as Record<string, unknown>)
      : {};
  const existingItems = Array.isArray(existing.items) ? existing.items : [];
  const fromSpreadsheet =
    typeof existingMeta.summary === "string" &&
    /imported from spreadsheet/i.test(existingMeta.summary);
  const rawItems =
    fromSpreadsheet && existingItems.length > 0 ? existingItems : result.items;
  const normalized = normalizeParsedItemCategories(
    rawItems.map((row, index) => {
      const item =
        row && typeof row === "object"
          ? (row as Record<string, unknown>)
          : {};
      return {
        ...item,
        description:
          typeof item.description === "string"
            ? item.description
            : String(item.description || `Item ${index + 1}`),
        brand: typeof item.brand === "string" ? item.brand : null,
        category: typeof item.category === "string" ? item.category : null,
        quantity:
          typeof item.quantity === "number" && Number.isFinite(item.quantity)
            ? item.quantity
            : 1,
        unit: typeof item.unit === "string" ? item.unit : "pcs",
      };
    }),
    result.productCategory
  );
  let items = normalized.items;
  if (!fromSpreadsheet) {
    const finalized = finalizeParsedItemsForRfq(
      normalized.items.map((row) => ({
        description: row.description,
        brand: row.brand,
        quantity: row.quantity,
        unit: row.unit,
        category: row.category,
      })),
      rfq.rawText
    );
    const finalizedNormalized = normalizeParsedItemCategories(
      finalized.map((row) => ({
        description: row.description || "Item",
        brand: row.brand ?? null,
        quantity: row.quantity ?? 1,
        unit: row.unit || "pcs",
        category: resolveProductCategory(row.category, row.description || ""),
      })),
      normalized.productCategory
    );
    items = finalizedNormalized.items;
  }
  const linesChanged =
    itemLineFingerprint(existingItems) !== itemLineFingerprint(items);
  const parsedCategory = retainLeadParsedCategory(
    rfq.parsedCategory,
    normalized.productCategory
  );
  const preservedSelections =
    linesChanged && rfq.productSelections
      ? preserveProductSelectionsOnReparse(rfq.productSelections, existingItems, items)
      : null;

  return prisma.rfq.update({
    where: { id: rfqId },
    data: {
      parsedCategory,
      parsedSpecs: {
        ...result.specs,
        items,
        _meta: {
          language: result.language,
          summary: fromSpreadsheet
            ? String(existingMeta.summary)
            : result.summary,
          itemCount: items.length,
        },
      } as Prisma.InputJsonValue,
      parseConfidence: result.confidence,
      parseError: parseNote,
      status,
      ...(linesChanged
        ? preservedSelections
          ? {
              productSelections:
                preservedSelections as unknown as Prisma.InputJsonValue,
            }
          : { productSelections: Prisma.DbNull }
        : {}),
      marketplacePrices: Prisma.DbNull,
      marketplaceQuery: null,
      marketplaceFetchedAt: null,
    },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      quotes: {
        orderBy: { createdAt: "desc" },
        select: { id: true, quoteNumber: true, status: true, grandTotal: true },
      },
    },
  });
}
