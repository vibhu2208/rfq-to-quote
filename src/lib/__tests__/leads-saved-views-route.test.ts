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
  })),
}));

const findFirst = vi.fn();
const create = vi.fn();
const update = vi.fn();
const updateMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    savedLeadView: {
      findFirst: (...args: unknown[]) => findFirst(...args),
      create: (...args: unknown[]) => create(...args),
      update: (...args: unknown[]) => update(...args),
      updateMany: (...args: unknown[]) => updateMany(...args),
    },
  },
}));

describe("POST /api/leads/saved-views", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("upserts when the same normalized name already exists", async () => {
    findFirst.mockResolvedValue({
      id: "view-1",
      userId: "user-1",
      name: "Hot leads",
    });
    update.mockResolvedValue({
      id: "view-1",
      name: "Hot leads",
      filters: { stage: "HOT" },
      columns: [],
      isDefault: false,
    });

    const { POST } = await import("@/app/api/leads/saved-views/route");
    const req = new NextRequest("http://localhost/api/leads/saved-views", {
      method: "POST",
      body: JSON.stringify({
        name: "  Hot leads  ",
        filters: { stage: "HOT" },
        columns: ["leadNumber"],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1", name: "Hot leads" },
    });
    expect(update).toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.id).toBe("view-1");
  });

  it("creates a new view when the name is new", async () => {
    findFirst.mockResolvedValue(null);
    create.mockResolvedValue({
      id: "view-2",
      name: "New",
      filters: {},
      columns: [],
      isDefault: false,
    });

    const { POST } = await import("@/app/api/leads/saved-views/route");
    const req = new NextRequest("http://localhost/api/leads/saved-views", {
      method: "POST",
      body: JSON.stringify({ name: "New", filters: {}, columns: [] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalled();
  });
});