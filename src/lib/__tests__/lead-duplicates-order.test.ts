import { describe, expect, it, vi, beforeEach } from "vitest";

const findMany = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: { findMany },
  },
}));

import { findDuplicateLeads } from "@/lib/leads/duplicates";

describe("findDuplicateLeads", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("requests oldest-first indexed matches and returns the earliest row", async () => {
    const old = {
      id: "a",
      leadNumber: "L-2026-00001",
      customerName: "Old",
      customerCompany: "",
      customerEmail: "x@y.z",
      customerPhone: "",
      leadStage: "NEW_LEAD",
      createdAt: new Date("2026-01-01"),
    };
    const newer = {
      ...old,
      id: "b",
      leadNumber: "L-2026-00099",
      customerName: "New",
      createdAt: new Date("2026-02-01"),
    };
    findMany.mockImplementation(async (args: { where: unknown }) => {
      if (JSON.stringify(args.where).includes("customerEmailNorm")) {
        return [old, newer];
      }
      return [];
    });

    const dupes = await findDuplicateLeads({ email: "x@y.z", take: 3 });
    expect(dupes[0]?.leadNumber).toBe("L-2026-00001");
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: "asc" } })
    );
  });

  it("threads owner scope into duplicate lookups", async () => {
    findMany.mockResolvedValue([]);
    await findDuplicateLeads({
      email: "x@y.z",
      take: 3,
      scopeWhere: { assignedToUserId: "rep-1" },
    });
    expect(JSON.stringify(findMany.mock.calls)).toContain("rep-1");
  });
});