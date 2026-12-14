import { describe, expect, it } from "vitest";
import {
  normalizeVendorsListStatusParam,
  parseVendorsListActiveFilter,
  vendorsListActiveFilterToStatusParam,
} from "@/lib/vendors-list-filters";

describe("vendors list status URL", () => {
  it("hydrates ACTIVE / INACTIVE case-insensitively", () => {
    expect(normalizeVendorsListStatusParam("inactive")).toBe("false");
    expect(normalizeVendorsListStatusParam("ACTIVE")).toBe("true");
    expect(
      parseVendorsListActiveFilter(new URLSearchParams("status=INACTIVE"))
    ).toBe("false");
    expect(
      parseVendorsListActiveFilter(new URLSearchParams("status=active&page=2"))
    ).toBe("true");
  });

  it("ignores unknown status values", () => {
    expect(normalizeVendorsListStatusParam("INVALID")).toBe("all");
    expect(
      parseVendorsListActiveFilter(new URLSearchParams("status=INVALID"))
    ).toBe("all");
  });

  it("falls back to legacy active=true|false when status absent", () => {
    expect(
      parseVendorsListActiveFilter(new URLSearchParams("active=false"))
    ).toBe("false");
  });

  it("prefers status over active when both are present", () => {
    expect(
      parseVendorsListActiveFilter(
        new URLSearchParams("status=INACTIVE&active=true")
      )
    ).toBe("false");
  });

  it("writes status params for the dropdown sync", () => {
    expect(vendorsListActiveFilterToStatusParam("true")).toBe("ACTIVE");
    expect(vendorsListActiveFilterToStatusParam("false")).toBe("INACTIVE");
    expect(vendorsListActiveFilterToStatusParam("all")).toBeNull();
  });
});