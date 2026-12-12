import { describe, expect, it } from "vitest";
import {
  campaignsListEmptyStateMessage,
  campaignsListFiltersActive,
} from "@/lib/campaigns/list-empty";

describe("campaignsListFiltersActive", () => {
  it("is true when search or status filter is narrowed", () => {
    expect(campaignsListFiltersActive("zzz-no-match", "ALL")).toBe(true);
    expect(campaignsListFiltersActive("", "DRAFT")).toBe(true);
    expect(campaignsListFiltersActive("", "ALL")).toBe(false);
  });
});

describe("campaignsListEmptyStateMessage", () => {
  it("differentiates filtered vs unfiltered empty tables", () => {
    expect(campaignsListEmptyStateMessage(true)).toBe("No matching campaigns");
    expect(campaignsListEmptyStateMessage(false)).toBe("No campaigns yet");
  });
});