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
const logLeadActivity = vi.fn();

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
  assignLead: vi.fn(),
}));
vi.mock("@/lib/leads/activity", () => ({
  logLeadActivity: (...args: unknown[]) => logLeadActivity(...args),
}));
vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

describe("PATCH /api/leads/[id] customerName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findFirst.mockResolvedValue({
      id: "lead-1",
      assignedToUserId: "user-1",
      organisationId: "org-1",
    });
    findUnique.mockResolvedValue({
      id: "lead-1",
      customerName: "Ada",
      customerPhone: "",
      customerEmail: "",
      rawText: "",
    });
    update.mockImplementation(async ({ data }: { data: { customerName?: string } }) => ({
      id: "lead-1",
      customerName: data.customerName ?? "Ada",
      assignedTo: null,
    }));
    logLeadActivity.mockResolvedValue({
      id: "act-1",
      type: "OTHER",
      title: "Contact updated",
      body: null,
      createdAt: new Date("2026-12-18T00:00:00.000Z"),
    });
  });

  it.each(["", "   "])("returns 400 for whitespace-only customerName %j", async (customerName) => {
    const { PATCH } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-1", {
      method: "PATCH",
      body: JSON.stringify({ customerName }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "lead-1" }) });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Contact name cannot be empty");
    expect(body.fieldErrors.customerName).toEqual(["Contact name cannot be empty"]);
    expect(update).not.toHaveBeenCalled();
  });

  it("trims customerName and logs Contact updated activity", async () => {
    const { PATCH } = await import("@/app/api/leads/[id]/route");
    const req = new NextRequest("http://localhost/api/leads/lead-1", {
      method: "PATCH",
      body: JSON.stringify({ customerName: "  Grace Hopper  " }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "lead-1" }) });

    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "lead-1" },
        data: expect.objectContaining({ customerName: "Grace Hopper" }),
      })
    );
    expect(logLeadActivity).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Contact updated", rfqId: "lead-1" })
    );
  });
});