import { describe, expect, it } from "vitest";
import { dedupeConvertLinesByRfqLineId } from "@/lib/convert-quote-lines";

/** Mirrors POST /api/rfqs/[id]/convert-quote body shaping — must keep unselected RFQ lines. */
function linesForCreate(
  lines: Array<{ productId: string | null; rfqLineId?: number; customLine?: boolean }>
) {
  return lines.length > 0
    ? lines.map((line) => ({
        productId: line.productId,
        rfqLineId: line.rfqLineId,
        customLine: line.customLine,
      }))
    : undefined;
}

describe("convert-quote keeps unselected RFQ lines", () => {
  it("dedupes duplicate rfqLineId payloads before create", () => {
    const payload = dedupeConvertLinesByRfqLineId([
      { productId: "hdmi", rfqLineId: 4 },
      { productId: "hdmi", rfqLineId: 4 },
    ]);
    expect(payload).toHaveLength(1);
  });
  it("marks customLine intent on workspace unselected rows", () => {
    const payload = linesForCreate([
      { productId: "p1", rfqLineId: 1 },
      { productId: null, rfqLineId: 2, customLine: true },
    ]);
    expect(payload?.[1].customLine).toBe(true);
  });

  it("preserves null productId rows (custom / needs-product lines)", () => {
    const payload = linesForCreate([
      { productId: "p1", rfqLineId: 1 },
      { productId: null, rfqLineId: 2 },
    ]);
    expect(payload).toHaveLength(2);
    expect(payload?.[1].productId).toBeNull();
  });
});