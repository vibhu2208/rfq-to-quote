import { describe, expect, it } from "vitest";
import type { LeadListDbRow } from "@/lib/leads/list-page-query";
import {
  leadPageTotalFromStageGroups,
  mapLeadListApiItem,
  newestDraftQuoteByLeadId,
  slimLeadListRow,
} from "@/lib/leads/list-page-query";

describe("leadPageTotalFromStageGroups", () => {
  const groups = [
    { leadStage: "NEW" as const, _count: { _all: 3 } },
    { leadStage: "QUOTE_SENT" as const, _count: { _all: 7 } },
  ];

  it("sums every stage when no stage filter is active", () => {
    expect(leadPageTotalFromStageGroups(groups, undefined)).toBe(10);
    expect(leadPageTotalFromStageGroups(groups, "all")).toBe(10);
  });

  it("returns the active stage bucket when filtered", () => {
    expect(leadPageTotalFromStageGroups(groups, "QUOTE_SENT")).toBe(7);
  });

  it("sums multiple stage filters", () => {
    expect(leadPageTotalFromStageGroups(groups, ["NEW", "QUOTE_SENT"])).toBe(10);
  });
});

describe("newestDraftQuoteByLeadId", () => {
  it("keeps only the newest draft per lead", () => {
    const map = newestDraftQuoteByLeadId([
      {
        id: "q1",
        rfqId: "l1",
        quoteNumber: "Q-1",
        status: "DRAFT",
        grandTotal: 1,
        version: 1,
        createdAt: new Date("2026-01-02"),
        sentAt: null,
      },
      {
        id: "q2",
        rfqId: "l1",
        quoteNumber: "Q-2",
        status: "DRAFT",
        grandTotal: 2,
        version: 2,
        createdAt: new Date("2026-01-01"),
        sentAt: null,
      },
    ]);
    expect(map.get("l1")?.id).toBe("q1");
  });
});

function minimalListRow(overrides: Partial<LeadListDbRow> = {}): LeadListDbRow {
  return {
    id: "lead-1",
    leadNumber: "L-1",
    channel: "MANUAL",
    subject: "Subject",
    rawText: "line one\nline two",
    customerName: "Ada",
    customerCompany: "",
    customerEmail: "",
    customerPhone: "",
    category: "",
    parsedCategory: null,
    parseConfidence: null,
    leadStage: "NEW",
    priority: "MEDIUM",
    intakeKind: "REQUIREMENT",
    junkReason: "",
    stageDetail: "",
    expectedValue: null,
    expectedClosureAt: null,
    nextFollowUpAt: null,
    slaDueAt: null,
    slaBreachedAt: null,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    assignedTo: null,
    followUps: [],
    quotes: [
      {
        id: "sent-1",
        quoteNumber: "Q-SENT",
        quoteName: "",
        status: "SENT",
        grandTotal: 100,
        version: 1,
        createdAt: new Date("2026-01-02"),
        sentAt: new Date("2026-01-02"),
      },
    ],
    _count: { quotes: 1, messages: 0, followUps: 0, attachments: 0 },
    ...overrides,
  };
}

describe("mapLeadListApiItem", () => {
  it("omits followUps from the JSON row and resolves nextFollowUpAt from open rows", () => {
    const row = minimalListRow({
      followUps: [
        { status: "PENDING", dueAt: new Date("2026-12-24T10:00:00.000Z") },
      ],
    });
    const mapped = mapLeadListApiItem(row, new Map());
    expect("followUps" in mapped).toBe(false);
    expect(mapped.nextFollowUpAt).toBe("2026-12-24T10:00:00.000Z");
    expect(typeof mapped.extractedRfqLineCount).toBe("number");
  });

  it("appends a hidden draft quote when the five newest omit it", () => {
    const mapped = mapLeadListApiItem(minimalListRow(), new Map([
      [
        "lead-1",
        {
          id: "draft-9",
          rfqId: "lead-1",
          quoteNumber: "Q-DRAFT",
          status: "DRAFT",
          grandTotal: 50,
          version: 1,
          createdAt: new Date("2025-12-01"),
          sentAt: null,
        },
      ],
    ]));
    expect(mapped.quotes.some((q) => q.id === "draft-9")).toBe(true);
  });
});

describe("slimLeadListRow", () => {
  it("truncates rawText for list payloads", () => {
    const long = "x".repeat(200);
    const slim = slimLeadListRow({ rawText: long });
    expect(slim.rawText.length).toBeLessThan(long.length);
    expect(slim.activities).toEqual([]);
  });
});