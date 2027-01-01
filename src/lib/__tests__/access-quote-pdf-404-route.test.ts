import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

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
    quote: {
      findFirst: (...args: unknown[]) => findFirst(...args),
    },
  },
}));

vi.mock("@/lib/pdf/render-quote-buffer", () => ({
  buildQuotePdfBuffer: vi.fn(),
}));

describe("GET /api/quotes/[id]/pdf owner scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAccessScope.mockResolvedValue({
      userId: "rep-1",
      organisationId: "org-1",
      canViewAllQuotes: false,
    });
  });

  it("returns 404 for an out-of-scope quote", async () => {
    findFirst.mockResolvedValue(null);
    const { GET } = await import("@/app/api/quotes/[id]/pdf/route");
    const req = new NextRequest("http://localhost/api/quotes/q-other/pdf");
    const res = await GET(req, { params: Promise.resolve({ id: "q-other" }) });
    expect(res.status).toBe(404);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "q-other",
          ownerUserId: "rep-1",
        }),
      })
    );
  });
});