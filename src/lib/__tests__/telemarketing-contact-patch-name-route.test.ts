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

const findUnique = vi.fn();
const update = vi.fn();
const logTelemarketingTimeline = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    telemarketingContact: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      findFirst: vi.fn(async () => ({ id: "contact-1", assignedToUserId: null })),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

vi.mock("@/lib/telemarketing/timeline", () => ({
  logTelemarketingTimeline: (...args: unknown[]) => logTelemarketingTimeline(...args),
}));

vi.mock("@/lib/telemarketing/move-to-lead", () => ({
  moveContactToLead: vi.fn(),
}));

describe("PATCH /api/telemarketing/contacts/[id] name", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({
      id: "contact-1",
      name: "Jane Doe",
      company: "Acme",
      role: "",
      phone: "555",
      email: "",
      callStatus: "NO_ACTION",
      tags: "[]",
      assignedToUserId: null,
    });
    update.mockResolvedValue({});
  });

  it.each(["", "   "])("returns 400 for whitespace-only name %j", async (name) => {
    const { PATCH } = await import("@/app/api/telemarketing/contacts/[id]/route");
    const req = new NextRequest("http://localhost/api/telemarketing/contacts/contact-1", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "contact-1" }) });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ error: "Contact name cannot be empty" });
    expect(update).not.toHaveBeenCalled();
    expect(logTelemarketingTimeline).not.toHaveBeenCalled();
  });
});