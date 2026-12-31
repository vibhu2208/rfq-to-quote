import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { fetchDrawerLeadDetail } = vi.hoisted(() => ({
  fetchDrawerLeadDetail: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: async (fn: () => unknown) => {
      await fn();
    },
  };
});

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "user-1" } },
    error: null,
  })),
}));

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "user-1",
    organisationId: "org-1",
    canViewAllLeads: true,
    canAssignLeads: true,
  })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findFirst: vi.fn(async () => ({
        id: "lead-1",
        assignedToUserId: "user-1",
        organisationId: "org-1",
      })),
    },
  },
}));

vi.mock("@/lib/leads/drawer-detail", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/leads/drawer-detail")>();
  return {
    ...actual,
    fetchDrawerLeadDetail,
  };
});

function drawerLeadFixture() {
  const now = new Date("2026-01-02T00:00:00.000Z");
  return {
    id: "lead-1",
    leadNumber: "L-1",
    channel: "EMAIL",
    subject: "RFQ",
    rawText: "Need 10 laptops",
    customerName: "Ada",
    customerCompany: "Acme",
    customerEmail: "ada@acme.test",
    customerPhone: "",
    category: "IT",
    parsedCategory: null,
    parsedSpecs: { _meta: { summary: "10 laptops" } },
    productSelections: null,
    parseConfidence: 0.82,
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
        id: "q-1",
        quoteNumber: "Q-1",
        status: "DRAFT",
        grandTotal: 1000,
        version: 1,
        needsAssistance: false,
        assistanceReason: "",
        lastBuyerReplyAt: null,
        lastReplyIntent: null,
        lastAnalysisSummary: "",
      },
    ],
    followUps: [],
    activities: [
      {
        id: "act-1",
        type: "NOTE",
        title: "Note",
        body: "",
        createdAt: now,
      },
    ],
    invoices: [],
  };
}

describe("GET /api/leads/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchDrawerLeadDetail.mockResolvedValue({
      lead: drawerLeadFixture(),
      dbMs: 42,
    });
  });

  it("returns drawer shape and Server-Timing for view=drawer", async () => {
    const { DRAWER_LEAD_DETAIL_KEYS } = await import("@/lib/leads/drawer-detail");
    const { GET } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-1?view=drawer");
    const res = await GET(req, { params: Promise.resolve({ id: "lead-1" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual([...DRAWER_LEAD_DETAIL_KEYS].sort());
    expect(body.quotes).toHaveLength(1);
    expect(body.invoices).toEqual([]);
    expect(body.activities).toHaveLength(1);
    const timing = res.headers.get("Server-Timing") ?? "";
    expect(timing).toMatch(/auth;dur=\d+/);
    expect(timing).toMatch(/db;dur=\d+/);
    expect(timing).toMatch(/total;dur=\d+/);
    expect(fetchDrawerLeadDetail).toHaveBeenCalledWith("lead-1");
  });
});