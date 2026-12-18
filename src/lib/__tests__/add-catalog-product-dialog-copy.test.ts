import { describe, expect, it } from "vitest";
import { addCatalogProductDialogCopy } from "@/lib/add-catalog-product-dialog-copy";

describe("addCatalogProductDialogCopy", () => {
  it('returns no-match copy by default and for explicit "no_match"', () => {
    const expected = {
      title: "Add to catalog",
      subtitle:
        "No catalog match for this requirement. Fill the product fields and save it to your catalog.",
    };
    expect(addCatalogProductDialogCopy()).toEqual(expected);
    expect(addCatalogProductDialogCopy("no_match")).toEqual(expected);
  });

  it('returns alternative copy for "alternative"', () => {
    expect(addCatalogProductDialogCopy("alternative")).toEqual({
      title: "Add alternative product",
      subtitle:
        "Create a new catalog product to use as an alternative for this requirement. To pick an existing catalog item instead, use Search catalog.",
    });
  });
});