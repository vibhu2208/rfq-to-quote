import { describe, expect, it } from "vitest";
import { productSelectionsSaveErrorMessage } from "@/lib/rfq-product-selections-save";

describe("productSelectionsSaveErrorMessage", () => {
  it("returns string API errors", () => {
    expect(productSelectionsSaveErrorMessage({ error: "RFQ locked" })).toBe(
      "RFQ locked"
    );
  });

  it("falls back when error shape is unknown", () => {
    expect(productSelectionsSaveErrorMessage(null, "Save failed")).toBe("Save failed");
  });
});