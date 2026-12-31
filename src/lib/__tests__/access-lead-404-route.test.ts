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

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "rep-1" } },
    error: null,
  })),
}));

const getAccessScope = vi.fn();
vi.mock("@/lib/access/scope", () => ({
  getAccessScope: (...args: unknown[]) => getAccessScope(...args),
}));

const findFirst = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findFirst: (...args: unknown[]) => findFirst(...args),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("@/lib/leads/drawer-detail", () => ({
  fetchDrawerLeadDetail: vi.fn(),
}));

describe("GET /api/leads/[id] owner scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAccessScope.mockResolvedValue({
      userId: "rep-1",
      organisationId: "org-1",
      canViewAllLeads: false,
      canAssignLeads: false,
    });
  });

  it("returns 404 when the lead belongs to another rep", async () => {
    findFirst.mockResolvedValue(null);
    const { GET } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-other");
    const res = await GET(req, { params: Promise.resolve({ id: "lead-other" }) });
    expect(res.status).toBe(404);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "lead-other",
          assignedToUserId: "rep-1",
        }),
      })
    );
  });
});
