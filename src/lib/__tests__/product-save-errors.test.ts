import { describe, expect, it } from "vitest";
import { mapProductSaveApiError } from "@/lib/products/product-save-errors";

describe("mapProductSaveApiError", () => {
  it("maps duplicate code 409 to inline code field error", () => {
    expect(
      mapProductSaveApiError(409, { error: "Product code already exists" })
    ).toEqual({ code: "Product code already exists" });
  });

  it("maps other API failures to dialog banner copy", () => {
    expect(mapProductSaveApiError(500, { error: "Server blew up" })).toEqual({
      banner: "Server blew up",
    });
    expect(mapProductSaveApiError(400, { error: "Update failed" })).toEqual({
      banner: "Update failed",
    });
  });

  it("maps zod flatten errors to a banner message", () => {
    expect(
      mapProductSaveApiError(400, {
        error: { fieldErrors: { taxRate: ["GST rate must be a number between 0 and 100 inclusive"] } },
      })
    ).toEqual({
      banner: "GST rate must be a number between 0 and 100 inclusive",
    });
  });
});