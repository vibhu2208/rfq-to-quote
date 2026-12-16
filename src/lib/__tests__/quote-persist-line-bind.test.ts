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
  ensureUniqueQuoteLineIds,
  mergePatchLineItemsWithExisting,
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

  it("keeps explicit cuid ids and sequential sortOrder for reorder payloads", () => {
    const ids = [
      "cmwmsw3sw0006lineaaaaaaaaaa",
      "cmwmsw3sw0006linebbbbbbbbbb",
      "cmwmsw3sw0006linecccccccccc",
    ];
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

describe("ensureUniqueQuoteLineIds", () => {
  it("replaces duplicate explicit ids so persist CTE insert cannot fail", () => {
    const shared = "cmwmsw3sw0006sameid00000001";
    const lines = ensureUniqueQuoteLineIds([
      { id: shared, description: "a", unitPrice: 1, qty: 1, sortOrder: 0 },
      { id: shared, description: "b", unitPrice: 2, qty: 1, sortOrder: 1 },
    ]);
    expect(lines[0]!.id).toBe(shared);
    expect(lines[1]!.id).not.toBe(shared);
    expect(lines[1]!.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });
});

describe("mergePatchLineItemsWithExisting (Q-2026-0155 shape)", () => {
  const existing = [
    {
      id: "cuid-0a",
      sortOrder: 0,
      productId: "p1",
      description: "",
      aliasName: "Line A",
      qty: 1,
      unit: "nos",
      unitPrice: 0,
      costPrice: null,
      costVendorName: "",
      discountPercent: 0,
      warrantyQty: 0,
      warrantyUnit: "years",
      warrantyService: "",
      taxRate: 18,
      customItem: false,
      rfqLineId: 1,
    },
    {
      id: "cuid-0b",
      sortOrder: 0,
      productId: "p1",
      description: "",
      aliasName: "Line B",
      qty: 1,
      unit: "nos",
      unitPrice: 0,
      costPrice: null,
      costVendorName: "",
      discountPercent: 0,
      warrantyQty: 0,
      warrantyUnit: "years",
      warrantyService: "",
      taxRate: 18,
      customItem: false,
      rfqLineId: 2,
    },
    {
      id: "uuid-11111111-1111-1111-1111-111111111111",
      sortOrder: 1,
      productId: null,
      description: "",
      aliasName: "Manual",
      qty: 2,
      unit: "nos",
      unitPrice: 5,
      costPrice: null,
      costVendorName: "",
      discountPercent: 0,
      warrantyQty: 0,
      warrantyUnit: "years",
      warrantyService: "",
      taxRate: 18,
      customItem: true,
      rfqLineId: null,
    },
  ];

  it("drops omitted rows when patch is shorter (authoritative line list)", () => {
    const merged = mergePatchLineItemsWithExisting(
      [
        {
          id: "cuid-0a",
          unitPrice: 99,
          qty: 1,
          description: "",
          sortOrder: 0,
        },
      ],
      existing
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]!.unitPrice).toBe(99);
    expect(merged[0]!.rfqLineId).toBe(1);
    expect(merged.map((l) => l.sortOrder)).toEqual([0]);
  });

  it("deleting one line while editing another yields exactly two rows (Q-2026-0155)", () => {
    const fullList = existing.map((row, index) => ({
      id: row.id,
      aliasName: row.aliasName,
      qty: Number(row.qty),
      unit: row.unit,
      unitPrice: index === 0 ? 99 : Number(row.unitPrice),
      taxRate: Number(row.taxRate),
      description: row.description,
      sortOrder: index,
    }));
    const deletedSecond = fullList.filter((l) => l.id !== "cuid-0b");
    const merged = mergePatchLineItemsWithExisting(deletedSecond, existing);
    expect(merged).toHaveLength(2);
    expect(merged.map((l) => l.id)).toEqual([
      "cuid-0a",
      "uuid-11111111-1111-1111-1111-111111111111",
    ]);
    expect(merged[0]!.unitPrice).toBe(99);
    expect(new Set(merged.map((l) => l.id)).size).toBe(2);
  });

  it("18 -> 17 lines keeps exact count with no resurrected ids", () => {
    const many = Array.from({ length: 18 }, (_, i) => ({
      id: `line-${i}`,
      sortOrder: i,
      productId: null as string | null,
      description: `D${i}`,
      aliasName: `L${i}`,
      qty: 1,
      unit: "nos",
      unitPrice: i + 1,
      costPrice: null,
      costVendorName: "",
      discountPercent: 0,
      warrantyQty: 0,
      warrantyUnit: "years" as const,
      warrantyService: "" as const,
      taxRate: 18,
      customItem: false,
      rfqLineId: i + 1,
    }));
    const existingMany = many.map((m) => ({
      ...m,
      qty: m.qty,
      unitPrice: m.unitPrice,
      costPrice: m.costPrice,
      discountPercent: m.discountPercent,
      taxRate: m.taxRate,
    }));
    const omitId = "line-5";
    const patch = many
      .filter((l) => l.id !== omitId)
      .map((l, i) => ({
        id: l.id,
        description: l.description,
        aliasName: l.aliasName,
        qty: l.qty,
        unit: l.unit,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        sortOrder: i,
      }));
    const merged = mergePatchLineItemsWithExisting(patch, existingMany);
    expect(merged).toHaveLength(17);
    expect(merged.some((l) => l.id === omitId)).toBe(false);
    expect(merged.map((l) => l.sortOrder)).toEqual(
      Array.from({ length: 17 }, (_, i) => i)
    );
  });

  it("3 -> 2 lines keeps exact count", () => {
    const three = existing.map((e) => ({
      id: e.id,
      aliasName: e.aliasName,
      qty: 1,
      unit: "nos",
      unitPrice: 10,
      taxRate: 18,
      description: "",
      sortOrder: 0,
    }));
    const two = three.filter((l) => l.id !== "cuid-0b").map((l, i) => ({ ...l, sortOrder: i }));
    const merged = mergePatchLineItemsWithExisting(two, existing);
    expect(merged).toHaveLength(2);
    expect(merged.map((l) => l.id)).toEqual([
      "cuid-0a",
      "uuid-11111111-1111-1111-1111-111111111111",
    ]);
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