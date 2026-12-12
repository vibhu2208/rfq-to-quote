import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    vendorOutreach: {
      groupBy: vi.fn(),
    },
  },
}));

describe("declinedOutreachCountsByVendorId", () => {
  it("returns an empty map when no vendor ids are passed", async () => {
    const { declinedOutreachCountsByVendorId } = await import(
      "@/lib/vendors/declined-outreach-counts"
    );
    const { prisma } = await import("@/lib/prisma");
    const map = await declinedOutreachCountsByVendorId([]);
    expect(map.size).toBe(0);
    expect(prisma.vendorOutreach.groupBy).not.toHaveBeenCalled();
  });
});