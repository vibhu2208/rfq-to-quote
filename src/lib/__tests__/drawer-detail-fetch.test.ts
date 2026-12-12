import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  DRAWER_LEAD_DETAIL_KEYS,
  assembleDrawerLeadFromSqlPayload,
  fetchDrawerLeadDetail,
} from "@/lib/leads/drawer-detail";

const queryRaw = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: queryRaw,
  },
}));

describe("assembleDrawerLeadFromSqlPayload", () => {
  it("builds drawer shape with negotiation messages and draft merge", () => {
    const now = "2026-01-02T00:00:00.000Z";
    const { lead } = assembleDrawerLeadFromSqlPayload({
      lead: {
        id: "lead-1",
        leadNumber: "L-1",
        channel: "EMAIL",
        subject: "RFQ",
        rawText: "Need switches",
        customerName: "Ada",
        customerCompany: "Acme",
        customerEmail: "ada@acme.test",
        customerPhone: "",
        category: "IT",
        parsedCategory: null,
        parsedSpecs: {},
        productSelections: null,
        parseConfidence: 0.5,
        parseError: null,
        leadStage: "QUALIFIED",
        priority: "MEDIUM",
        intakeKind: "REQUIREMENT",
        junkReason: "",
        expectedValue: null,
        expectedClosureAt: null,
        nextFollowUpAt: null,
        disqualifyReason: "",
        createdAt: now,
        updatedAt: now,
        assignedTo: null,
        quotes: [
          {
            id: "q-neg",
            quoteNumber: "Q-N",
            status: "UNDER_NEGOTIATION",
            grandTotal: 900,
            version: 2,
            needsAssistance: false,
            assistanceReason: "",
            lastBuyerReplyAt: null,
            lastReplyIntent: null,
            lastAnalysisSummary: "",
          },
        ],
        followUps: [],
      },
      activities: [
        {
          id: "act-1",
          type: "NOTE",
          title: "Note",
          body: "",
          createdAt: now,
        },
      ],
      draftQuote: {
        id: "q-draft",
        quoteNumber: "Q-D",
        status: "DRAFT",
        grandTotal: 100,
        version: 1,
        needsAssistance: false,
        assistanceReason: "",
        lastBuyerReplyAt: null,
        lastReplyIntent: null,
        lastAnalysisSummary: "",
      },
      inboundMessages: [
        {
          quoteId: "q-neg",
          message: {
            id: "m-1",
            subject: "Re",
            body: "Counter",
            intent: "COUNTER_OFFER",
            analysis: {},
            createdAt: now,
            fromEmail: "buyer@test",
          },
        },
      ],
    });

    expect(lead).not.toBeNull();
    expect(Object.keys(lead!).sort()).toEqual([...DRAWER_LEAD_DETAIL_KEYS].sort());
    expect(lead!.quotes).toHaveLength(2);
    const neg = (lead!.quotes as Array<{ id: string; messages?: unknown[] }>).find(
      (q) => q.id === "q-neg"
    );
    expect(neg?.messages).toHaveLength(1);
    const draft = (lead!.quotes as Array<{ id: string; messages?: unknown[] }>).find(
      (q) => q.id === "q-draft"
    );
    expect(draft).toBeTruthy();
    expect(draft?.messages ?? []).toHaveLength(0);
    expect(lead!.invoices).toEqual([]);
  });
});

describe("fetchDrawerLeadDetail SQL", () => {
  const drawerDetailSrc = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../leads/drawer-detail.ts"),
    "utf8"
  );

  it("orders quote json_agg by subquery column, not the q_row alias", () => {
    expect(drawerDetailSrc).not.toMatch(/json_agg\(q_row ORDER BY q_row/);
    expect(drawerDetailSrc).toMatch(
      /json_agg\(sub\.q_row ORDER BY sub\."createdAt" DESC\)/
    );
  });

  it("orders follow-up json_agg by subquery column, not the f_row alias", () => {
    expect(drawerDetailSrc).not.toMatch(/json_agg\(f_row ORDER BY f_row/);
    expect(drawerDetailSrc).toMatch(/json_agg\(fs\.f_row ORDER BY fs\."dueAt" ASC\)/);
  });
});

describe("fetchDrawerLeadDetail", () => {
  beforeEach(() => {
    queryRaw.mockReset();
  });

  it("uses a single $queryRaw round-trip", async () => {
    queryRaw.mockResolvedValue([
      {
        payload: {
          lead: null,
          activities: [],
          draftQuote: null,
          inboundMessages: [],
        },
      },
    ]);
    const result = await fetchDrawerLeadDetail("missing");
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(result.lead).toBeNull();
    expect(result.dbMs).toBeGreaterThanOrEqual(0);
  });
});