import { describe, expect, it } from "vitest";
import { productDisplayId } from "@/lib/products/product-display-id";

describe("productDisplayId", () => {
  it("prefers sourceProductId over code", () => {
    expect(
      productDisplayId({
        sourceProductId: "EXCEL-1",
        code: "CCTV-CAM-DOME",
        id: "cmvtojpu40029m3igghof81er",
      })
    ).toBe("EXCEL-1");
  });

  it("uses catalog code when source id is missing", () => {
    expect(
      productDisplayId({
        sourceProductId: null,
        code: "CCTV-CAM-DOME",
        id: "cmvtojpu40029m3igghof81er",
      })
    ).toBe("CCTV-CAM-DOME");
  });

  it("falls back to database id when no human code exists", () => {
    expect(
      productDisplayId({
        sourceProductId: "",
        code: "",
        id: "cmvtojpu40029m3igghof81er",
      })
    ).toBe("cmvtojpu40029m3igghof81er");
  });

  it("returns em dash when nothing is set", () => {
    expect(productDisplayId({})).toBe("—");
  });
});