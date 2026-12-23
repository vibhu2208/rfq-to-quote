import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

const countMock = vi.fn();
const findManyMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    vendor: {
      count: (...args: unknown[]) => countMock(...args),
      findMany: (...args: unknown[]) => findManyMock(...args),
    },
  },
}));

describe("fetchVendorDirectoryListPage", () => {
  beforeEach(() => {
    countMock.mockReset();
    findManyMock.mockReset();
  });

  it("runs count and findMany in parallel for the requested page", async () => {
    countMock.mockResolvedValue(120);
    findManyMock.mockResolvedValue([{ id: "v1" }]);

    const { fetchVendorDirectoryListPage } = await import(
      "@/lib/vendors/list-page-query"
    );
    const orderBy: Prisma.VendorOrderByWithRelationInput[] = [
      { active: "desc" },
      { name: "asc" },
    ];
    const result = await fetchVendorDirectoryListPage({
      where: { active: true },
      orderBy,
      requestedPage: 2,
      pageSize: 50,
    });

    expect(result).toEqual({ total: 120, page: 2, vendors: [{ id: "v1" }] });
    expect(countMock).toHaveBeenCalledOnce();
    expect(findManyMock).toHaveBeenCalledOnce();
    expect(findManyMock.mock.calls[0][0].skip).toBe(50);
  });

  it("refetches when the page clamp moves off the requested page", async () => {
    countMock.mockResolvedValue(30);
    findManyMock
      .mockResolvedValueOnce([{ id: "stale" }])
      .mockResolvedValueOnce([{ id: "clamped" }]);

    const { fetchVendorDirectoryListPage } = await import(
      "@/lib/vendors/list-page-query"
    );
    const orderBy: Prisma.VendorOrderByWithRelationInput[] = [{ name: "asc" }];
    const result = await fetchVendorDirectoryListPage({
      where: {},
      orderBy,
      requestedPage: 5,
      pageSize: 50,
    });

    expect(result.page).toBe(1);
    expect(result.vendors).toEqual([{ id: "clamped" }]);
    expect(findManyMock).toHaveBeenCalledTimes(2);
    expect(findManyMock.mock.calls[1][0].skip).toBe(0);
  });
});