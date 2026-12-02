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
  });
});