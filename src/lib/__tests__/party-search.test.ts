import { describe, expect, it } from "vitest";
import {
  extractNormalizedPhoneSearchDigits,
  normalizePartySearchQuery,
  rankPartiesByQuery,
} from "@/lib/party-search";

describe("normalizePartySearchQuery", () => {
  it("trims and collapses internal whitespace", () => {
    expect(normalizePartySearchQuery("  3A   Exports  ")).toBe("3A Exports");
  });
});

describe("extractNormalizedPhoneSearchDigits", () => {
  it("normalizes spaced local numbers", () => {
    expect(extractNormalizedPhoneSearchDigits("93500 18200")).toBe("9350018200");
  });

  it("strips +91 country code", () => {
    expect(extractNormalizedPhoneSearchDigits("+919350018200")).toBe("9350018200");
  });

  it("strips +91 and formatting characters", () => {
    expect(extractNormalizedPhoneSearchDigits("+91 70178-36661")).toBe("7017836661");
  });

  it("strips leading trunk 0", () => {
    expect(extractNormalizedPhoneSearchDigits("07017836661")).toBe("7017836661");
  });

  it("keeps short digit-only phone fragments (>= 4)", () => {
    expect(extractNormalizedPhoneSearchDigits("70178")).toBe("70178");
  });

  it("returns null for non-phone text", () => {
    expect(extractNormalizedPhoneSearchDigits("3A Exports")).toBeNull();
  });

  it("returns null when too few digits", () => {
    expect(extractNormalizedPhoneSearchDigits("12")).toBeNull();
  });
});

describe("rankPartiesByQuery", () => {
  const partyWithPhone = {
    legalName: "Acme Corp",
    tradeName: null,
    code: "C-0001",
    gstin: null,
    phone: "70178 36661",
    phone2: null,
    contacts: [] as Array<{ phone?: string | null }>,
  };

  const partyByName = {
    legalName: "3A Exports",
    tradeName: null,
    code: "C-0002",
    gstin: null,
    phone: null,
    phone2: null,
    contacts: [],
  };

  it("ranks phone match for normalized query digits", () => {
    const ranked = rankPartiesByQuery([partyWithPhone], "7017836661");
    expect(ranked).toHaveLength(1);
    expect(ranked[0].legalName).toBe("Acme Corp");
  });

  it("ranks phone match for +91 query", () => {
    const ranked = rankPartiesByQuery([partyWithPhone], "+917017836661");
    expect(ranked[0].legalName).toBe("Acme Corp");
  });

  it("ranks phone match for formatted query", () => {
    const ranked = rankPartiesByQuery([partyWithPhone], "70178-36661");
    expect(ranked[0].legalName).toBe("Acme Corp");
  });

  it("matches name when query has extra spaces", () => {
    const ranked = rankPartiesByQuery([partyByName], "3A  Exports");
    expect(ranked[0].legalName).toBe("3A Exports");
  });
});