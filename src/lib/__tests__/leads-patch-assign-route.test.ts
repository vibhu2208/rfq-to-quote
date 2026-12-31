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

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "user-1",
    organisationId: "org-1",
    canViewAllLeads: true,
    canAssignLeads: true,
  })),
}));

const findUnique = vi.fn();
const findFirst = vi.fn();
const update = vi.fn();
const assignLead = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      findFirst: (...args: unknown[]) => findFirst(...args),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

vi.mock("@/lib/leads/assignment", () => ({
  assignLead: (...args: unknown[]) => assignLead(...args),
}));
vi.mock("@/lib/leads/activity", () => ({
  logLeadActivity: vi.fn(),
}));
vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

describe("PATCH /api/leads/[id] assignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findFirst.mockResolvedValue({
      id: "lead-1",
      assignedToUserId: "user-1",
      organisationId: "org-1",
    });
    assignLead.mockResolvedValue({
      id: "lead-1",
      assignedToUserId: "rep-2",
      assignedTo: { id: "rep-2", name: "Riya", email: "riya@example.com" },
    });
  });

  it("assigns without a second lead reload", async () => {
    const { PATCH } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-1", {
      method: "PATCH",
      body: JSON.stringify({ assignedToUserId: "rep-2" }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "lead-1" }) });
    expect(res.status).toBe(200);
    expect(assignLead).toHaveBeenCalledWith(
      expect.objectContaining({
        rfqId: "lead-1",
        toUserId: "rep-2",
      })
    );
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    await expect(res.json()).resolves.toEqual({
      id: "lead-1",
      assignedToUserId: "rep-2",
      assignedTo: { id: "rep-2", name: "Riya", email: "riya@example.com" },
    });
  });
});
