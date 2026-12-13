import { describe, expect, it } from "vitest";
import {
  clientListTypeFilterIsActive,
  clientTypeFilterApplies,
  normalizeClientListTypeFilter,
} from "@/lib/clients-list-filters";

describe("client list type filter", () => {
  const known = ["Dealer", "End user"];

  it("ignores unknown type params once types are known", () => {
    expect(normalizeClientListTypeFilter("INVALID", known)).toBe("");
    expect(clientTypeFilterApplies("INVALID", known)).toBe(false);
    expect(clientListTypeFilterIsActive("INVALID", known)).toBe(false);
  });

  it("keeps valid type filters", () => {
    expect(normalizeClientListTypeFilter("Dealer", known)).toBe("Dealer");
    expect(clientListTypeFilterIsActive("Dealer", known)).toBe(true);
  });
});