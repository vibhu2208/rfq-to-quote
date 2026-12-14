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
    session: { user: { id: "user-1" } },
    error: null,
  })),
}));

const findUnique = vi.fn();
const update = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

vi.mock("@/lib/leads/assignment", () => ({
  assignLead: vi.fn(),
}));
vi.mock("@/lib/leads/activity", () => ({
  logLeadActivity: vi.fn(),
}));
vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

describe("PATCH /api/leads/[id] expectedValue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for negative expectedValue without touching the database", async () => {
    const { PATCH } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-1", {
      method: "PATCH",
      body: JSON.stringify({ expectedValue: -1 }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "lead-1" }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/greater than or equal to 0/i);
    expect(findUnique).not.toHaveBeenCalled();
  });
});