import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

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
    canViewAllTelemarketing: true,
    canAssignTelemarketing: true,
  })),
}));

const create = vi.fn();
const findMany = vi.fn();
const logTelemarketingTimeline = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    telemarketingContact: {
      create: (...args: unknown[]) => create(...args),
      findMany: (...args: unknown[]) => findMany(...args),
      findFirst: vi.fn(async () => ({ id: "existing-1", assignedToUserId: "user-1" })),
    },
  },
}));

vi.mock("@/lib/telemarketing/timeline", () => ({
  logTelemarketingTimeline: (...args: unknown[]) => logTelemarketingTimeline(...args),
}));

describe("POST /api/telemarketing/contacts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    create.mockImplementation(async (args: { data: { name: string } }) => ({
      id: "new-1",
      name: args.data.name,
      company: "",
      role: "",
      phone: "9876543210",
      email: "",
      source: "MANUAL",
      callStatus: "NO_ACTION",
      tags: "[]",
      assignedToUserId: null,
      convertedLeadId: null,
      archivedAt: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      assignedTo: null,
      _count: { reminders: 0, calls: 0, alternatives: 0 },
    }));
  });

  it("returns 400 for whitespace-only name", async () => {
    const { POST } = await import("@/app/api/telemarketing/contacts/route");
    const req = new NextRequest("http://localhost/api/telemarketing/contacts", {
      method: "POST",
      body: JSON.stringify({
        contacts: [{ name: "   ", phone: "9876543210", email: "" }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.errors).toEqual([
      { index: 0, error: "Contact name cannot be empty" },
    ]);
    expect(create).not.toHaveBeenCalled();
  });

  it("returns 409 when phone duplicates an existing contact", async () => {
    findMany.mockResolvedValue([{ id: "c-existing", name: "Jane Doe", phone: "9876543210" }]);
    const { POST } = await import("@/app/api/telemarketing/contacts/route");
    const req = new NextRequest("http://localhost/api/telemarketing/contacts", {
      method: "POST",
      body: JSON.stringify({
        contacts: [{ name: "Bob", phone: "9876543210", email: "" }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("Phone number already in use by Jane Doe");
    expect(create).not.toHaveBeenCalled();
  });
});