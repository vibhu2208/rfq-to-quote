import { describe, expect, it } from "vitest";
import { dedupeConvertLinesByRfqLineId } from "@/lib/convert-quote-lines";

describe("dedupeConvertLinesByRfqLineId", () => {
  it("keeps the first row per rfqLineId when workspace sends duplicates", () => {
    const lines = dedupeConvertLinesByRfqLineId([
      { rfqLineId: 1, productId: "a" },
      { rfqLineId: 2, productId: "b" },
      { rfqLineId: 3, productId: "c" },
      { rfqLineId: 4, productId: "hdmi-1" },
      { rfqLineId: 4, productId: "hdmi-1" },
    ]);
    expect(lines).toHaveLength(4);
    expect(lines.map((l) => l.rfqLineId)).toEqual([1, 2, 3, 4]);
  });

  it("does not collapse rows with no rfqLineId", () => {
    const lines = dedupeConvertLinesByRfqLineId([
      { productId: "x" },
      { productId: "y" },
    ]);
    expect(lines).toHaveLength(2);
  });
});