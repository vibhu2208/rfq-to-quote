import { beforeEach, describe, expect, it, vi } from "vitest";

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

const findMany = vi.fn();
const findUnique = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findMany: (...args: unknown[]) => findMany(...args),
      findUnique: (...args: unknown[]) => findUnique(...args),
    },
  },
}));

describe("GET /api/leads/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only the current user for sales reps without assign permission", async () => {
    getAccessScope.mockResolvedValue({
      userId: "rep-1",
      organisationId: "org-1",
      permissions: [],
    });
    findUnique.mockResolvedValue({
      id: "rep-1",
      name: "Rep One",
      email: "rep@example.com",
    });

    const { GET } = await import("@/app/api/leads/users/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toEqual([
      { id: "rep-1", name: "Rep One", email: "rep@example.com" },
    ]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("returns the org directory when the user can assign leads", async () => {
    getAccessScope.mockResolvedValue({
      userId: "mgr-1",
      organisationId: "org-1",
      permissions: ["leads.assign"],
    });
    findMany.mockResolvedValue([
      { id: "rep-1", name: "Rep", email: "rep@example.com" },
      { id: "mgr-1", name: "Manager", email: "mgr@example.com" },
    ]);

    const { GET } = await import("@/app/api/leads/users/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(2);
    expect(findUnique).not.toHaveBeenCalled();
  });
});