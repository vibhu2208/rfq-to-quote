import { describe, expect, it } from "vitest";
import {
  assignCategoryModalEscapeActive,
  vendorMappingListLoadSettles,
} from "@/lib/admin-vendor-list-fetch";

describe("vendorMappingListLoadSettles", () => {
  it("allows only the latest search request to settle", () => {
    expect(vendorMappingListLoadSettles(1, 2)).toBe(false);
    expect(vendorMappingListLoadSettles(2, 2)).toBe(true);
  });

  it("drops stale vendor list responses in order", () => {
    let currentId = 0;
    const results: string[] = [];
    const run = (label: string) => {
      const id = ++currentId;
      return (apply: boolean) => {
        if (apply && vendorMappingListLoadSettles(id, currentId)) {
          results.push(label);
        }
      };
    };
    const first = run("GLA");
    const second = run("zzzzqqq");
    first(true);
    second(true);
    expect(results).toEqual(["zzzzqqq"]);
  });
});

describe("assignCategoryModalEscapeActive", () => {
  it("is active only while the modal is open and not saving", () => {
    expect(assignCategoryModalEscapeActive(true, false)).toBe(true);
    expect(assignCategoryModalEscapeActive(true, true)).toBe(false);
    expect(assignCategoryModalEscapeActive(false, false)).toBe(false);
  });
});