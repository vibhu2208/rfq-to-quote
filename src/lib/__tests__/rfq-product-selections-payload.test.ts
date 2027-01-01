import { describe, expect, it } from "vitest";
import { buildRfqProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";

describe("buildRfqProductSelectionsPayload", () => {
  it("includes line and vendor picks for PATCH", () => {
    const payload = buildRfqProductSelectionsPayload({
      lineSelection: { 1: "prod-a", 2: "prod-b" },
      selectionSource: { 1: "saved", 2: "suggested" },
      lineVendorSelection: { 1: "ven-1" },
      selectedIds: new Set(["prod-a"]),
      extraMatchesByLine: {},
      matches: [],
      addedLines: [],
    });
    expect(payload.lineSelection).toEqual({ "1": "prod-a", "2": "prod-b" });
    expect(payload.selectionSource).toEqual({ "1": "saved", "2": "suggested" });
    expect(payload.lineVendorSelection).toEqual({ "1": "ven-1" });
    expect(payload.selectedIds).toEqual(["prod-a"]);
    expect(payload.clearedLineNumbers).toEqual([]);
  });

  it("persists cleared line numbers", () => {
    const payload = buildRfqProductSelectionsPayload({
      lineSelection: {},
      selectionSource: {},
      lineVendorSelection: {},
      selectedIds: new Set(),
      extraMatchesByLine: {},
      matches: [],
      addedLines: [],
      clearedLineNumbers: new Set([2, 1]),
    });
    expect(payload.clearedLineNumbers).toEqual([1, 2]);
  });

  it("includes addedLines in PATCH payload", () => {
    const payload = buildRfqProductSelectionsPayload({
      lineSelection: {},
      selectionSource: {},
      lineVendorSelection: {},
      selectedIds: new Set(),
      extraMatchesByLine: {},
      matches: [],
      addedLines: [
        {
          lineNumber: 2,
          description: "Missing parser line",
          quantity: 1,
          unit: "pcs",
        },
      ],
    });
    expect(payload.addedLines).toHaveLength(1);
    expect(payload.addedLines[0]?.description).toBe("Missing parser line");
  });
});