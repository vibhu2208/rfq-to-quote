import { describe, expect, it } from "vitest";
import {
  telemarketingListFiltersActive,
  telemarketingMoreFiltersActive,
} from "@/lib/telemarketing/list-empty";

const defaults = {
  q: "",
  status: "ALL",
  source: "ALL",
  view: "active" as const,
  assignee: "ALL",
  districtTag: "ALL",
  boardTag: "ALL",
  otherTag: "ALL",
};

describe("telemarketingMoreFiltersActive", () => {
  it("is true when assignee or tag filters are set", () => {
    expect(telemarketingMoreFiltersActive("ALL", "ALL", "ALL")).toBe(false);
    expect(telemarketingMoreFiltersActive("user-1", "ALL", "ALL")).toBe(true);
    expect(telemarketingMoreFiltersActive("ALL", "Pune", "ALL")).toBe(true);
  });
});

describe("telemarketingListFiltersActive", () => {
  it("is false on the default view", () => {
    expect(telemarketingListFiltersActive(defaults)).toBe(false);
  });

  it("is true for search with no matches (e.g. zzz-no-match)", () => {
    expect(telemarketingListFiltersActive({ ...defaults, q: "zzz-no-match" })).toBe(
      true
    );
  });

  it("is true for status tab, source, archived view, or more filters", () => {
    expect(telemarketingListFiltersActive({ ...defaults, status: "NEW" })).toBe(
      true
    );
    expect(telemarketingListFiltersActive({ ...defaults, source: "IMPORT" })).toBe(
      true
    );
    expect(
      telemarketingListFiltersActive({ ...defaults, view: "archived" })
    ).toBe(true);
    expect(
      telemarketingListFiltersActive({ ...defaults, districtTag: "Mumbai" })
    ).toBe(true);
  });
});