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

describe("PATCH /api/telemarketing/contacts/[id] note", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({
      id: "contact-1",
      name: "Jane",
      company: "Acme",
      role: "",
      phone: "555",
      email: "",
      callStatus: "NO_ACTION",
      tags: "[]",
      assignedToUserId: null,
    });
    logTelemarketingTimeline.mockResolvedValue({ id: "evt-1" });
  });

  it("logs a note and bumps contact updatedAt", async () => {
    const freshUpdatedAt = new Date("2026-12-17T22:00:00.000Z");
    update.mockResolvedValue({ updatedAt: freshUpdatedAt });

    const { PATCH } = await import("@/app/api/telemarketing/contacts/[id]/route");
    const req = new NextRequest("http://localhost/api/telemarketing/contacts/contact-1", {
      method: "PATCH",
      body: JSON.stringify({ note: "Follow up next week" }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "contact-1" }) });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, updatedAt: freshUpdatedAt.toISOString() });

    expect(logTelemarketingTimeline).toHaveBeenCalledWith(
      expect.objectContaining({
        contactId: "contact-1",
        type: "NOTE",
        body: "Follow up next week",
        actorId: "user-1",
      })
    );

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "contact-1" },
        data: expect.objectContaining({
          updatedAt: expect.any(Date),
        }),
        select: { updatedAt: true },
      })
    );
  });
});