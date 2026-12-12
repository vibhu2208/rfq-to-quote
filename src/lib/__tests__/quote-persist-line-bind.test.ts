import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

import {
  bindQuoteLineIdsFromExisting,
  quoteUpdateSchema,
  sortQuoteLineRowsByDisplayOrder,
} from "@/lib/quote-persist";

describe("sortQuoteLineRowsByDisplayOrder", () => {
  it("orders by sortOrder then id when sort orders duplicate", () => {
    const idA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const idB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  const ordered = sortQuoteLineRowsByDisplayOrder([
      { id: idB, sortOrder: 0 },
      { id: idA, sortOrder: 0 },
      { id: "cccccccc-cccc-cccc-cccc-cccccccccccc", sortOrder: 1 },
    ]);
    expect(ordered.map((r) => r.id)).toEqual([idA, idB, "cccccccc-cccc-cccc-cccc-cccccccccccc"]);
  });
});

describe("bindQuoteLineIdsFromExisting", () => {
  const duplicateSortExisting = [
    { id: "id-0a", sortOrder: 0 },
    { id: "id-0b", sortOrder: 0 },
    { id: "id-1a", sortOrder: 1 },
    { id: "id-1b", sortOrder: 1 },
    { id: "id-2", sortOrder: 2 },
  ];

  it("binds missing ids by display index, not duplicate sortOrder slots", () => {
    const bound = bindQuoteLineIdsFromExisting(
      [
        { description: "line 0", unitPrice: 10, qty: 1, sortOrder: 99 },
        { description: "line 1", unitPrice: 20, qty: 1, sortOrder: 88 },
        { description: "line 2", unitPrice: 30, qty: 1, sortOrder: 77 },
      ],
      duplicateSortExisting.slice(0, 3)
    );
    expect(bound.map((l) => l.id)).toEqual(["id-0a", "id-0b", "id-1a"]);
    expect(bound.map((l) => l.sortOrder)).toEqual([0, 1, 2]);
  });

  it("keeps explicit ids and sequential sortOrder for reorder payloads", () => {
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const bound = bindQuoteLineIdsFromExisting(
      [
        { id: ids[2], description: "third", unitPrice: 3, qty: 1, sortOrder: 0 },
        { id: ids[0], description: "first", unitPrice: 1, qty: 1, sortOrder: 1 },
        { id: ids[1], description: "second", unitPrice: 2, qty: 1, sortOrder: 2 },
      ],
      ids.map((id, sortOrder) => ({ id, sortOrder }))
    );
    expect(bound.map((l) => l.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(bound.map((l) => l.sortOrder)).toEqual([0, 1, 2]);
  });
});

describe("quoteUpdateSchema.buyerGstin", () => {
  it("accepts null and empty string to clear GSTIN", () => {
    for (const value of [null, ""]) {
      const parsed = quoteUpdateSchema.safeParse({ buyerGstin: value });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.buyerGstin).toBe("");
      }
    }
  });

  it("normalizes a provided GSTIN", () => {
    const parsed = quoteUpdateSchema.safeParse({
      buyerGstin: "  27aaaaa0000a1z5  ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.buyerGstin).toBe("27AAAAA0000A1Z5");
    }
  });
});