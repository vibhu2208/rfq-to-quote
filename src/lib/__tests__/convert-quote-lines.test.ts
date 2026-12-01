import { describe, expect, it } from "vitest";

/** Mirrors POST /api/rfqs/[id]/convert-quote body shaping — must keep unselected RFQ lines. */
function linesForCreate(
  lines: Array<{ productId: string | null; rfqLineId?: number }>
) {
  return lines.length > 0
    ? lines.map((line) => ({
        productId: line.productId,
        rfqLineId: line.rfqLineId,
      }))
    : undefined;
}

describe("convert-quote keeps unselected RFQ lines", () => {
  it("preserves null productId rows (custom / needs-product lines)", () => {
    const payload = linesForCreate([
      { productId: "p1", rfqLineId: 1 },
      { productId: null, rfqLineId: 2 },
    ]);
    expect(payload).toHaveLength(2);
    expect(payload?.[1].productId).toBeNull();
  });
});