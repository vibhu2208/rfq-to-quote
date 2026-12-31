import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: async (fn: () => unknown) => {
      await fn();
    },
  };
});

const findUnique = vi.fn();
const update = vi.fn();
const executeRaw = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findUnique,
      findFirst: vi.fn(async () => ({
        id: "rfq-1",
        assignedToUserId: "u1",
        organisationId: "org-1",
      })),
      update,
    },
    $executeRaw: executeRaw,
  },
}));

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({ session: { user: { id: "u1" } }, error: null })),
}));

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "u1",
    organisationId: "org-1",
    canViewAllLeads: true,
    canAssignLeads: true,
  })),
}));

vi.mock("@/lib/active-catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/active-catalog")>();
  return {
    ...actual,
    catalogWarmReady: Promise.resolve(),
    consumeLastCatalogLoadMs: vi.fn(() => 0),
    ensureActiveCatalogWarm: vi.fn(async () => undefined),
  };
});

const getWorkspaceCatalogMatch = vi.fn(async () => ({
  keywords: ["rack"],
  requirements: [],
  itemMatches: [
    {
      lineNumber: 1,
      requirement: { lineNumber: 1, description: "Rack", quantity: 1, unit: "pcs" },
      keywords: [],
      matches: [
        {
          score: 90,
          product: {
            id: "rack-1",
            name: "Rack",
            description: "",
            code: "R",
            unit: "pcs",
            offerPrice: 100,
            lastPrice: 100,
            taxRate: 18,
            matchedTokens: [],
          },
        },
      ],
    },
  ],
  matches: [],
  reranked: false,
  aiEligible: false,
}));

vi.mock("@/lib/rfq-workspace-match-cache", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/rfq-workspace-match-cache")>();
  return {
    ...actual,
    getWorkspaceCatalogMatch,
    invalidateWorkspaceMatchCache: vi.fn(),
  };
});

vi.mock("@/lib/server-timing", () => ({
  withServerTiming: (body: unknown) => Response.json(body),
}));

describe("GET /api/rfqs/[id]/matches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({
      id: "rfq-1",
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      parsedCategory: "NETWORKING",
      parsedSpecs: { items: [{ description: "Rack", quantity: 1, unit: "pcs" }] },
      subject: "Rack",
      rawText: "Rack",
    });
  });

  it("never writes productSelections or patches the RFQ", async () => {
    const { GET } = await import("@/app/api/rfqs/[id]/matches/route");
    const req = new NextRequest("http://localhost/api/rfqs/rfq-1/matches?refresh=1");
    const res = await GET(req, { params: Promise.resolve({ id: "rfq-1" }) });
    expect(res.status).toBe(200);
    expect(findUnique).toHaveBeenCalled();
    expect(getWorkspaceCatalogMatch).toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });
});