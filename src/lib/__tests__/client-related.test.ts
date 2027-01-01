import { describe, expect, it } from "vitest";
import {
  CLIENT_BOOKS_BALANCE_NOTE,
  clientMatchNames,
  leadMatchesClient,
  normalizeCompanyName,
  quoteActivitySummary,
  quoteMatchesClient,
} from "@/lib/client-related";

const client = {
  id: "party_3a",
  legalName: "3A Exports",
  tradeName: "3A",
  gstin: "27AAAAA0000A1Z5",
  email: "accounts@3aexports.example",
};

describe("client related work matching", () => {
  it("does not use a very short trade name as a company match", () => {
    expect(clientMatchNames(client)).toEqual(["3A Exports"]);
  });

  it("includes gstin legal name and normalises buyer whitespace", () => {
    const uni = {
      id: "p_gla",
      legalName: "GLA UNIVERSITY",
      tradeName: null,
      gstinLegalName: "GLA UNIVERSITY",
      gstin: null,
      email: null,
    };
    expect(clientMatchNames(uni)).toEqual(["GLA UNIVERSITY"]);
    expect(normalizeCompanyName("GLA  UNIVERSITY")).toBe("gla university");
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "GLA  UNIVERSITY",
          buyerName: "",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        uni
      )
    ).toBe(true);
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "",
          buyerName: "GLA UNIVERSITY",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        uni
      )
    ).toBe(false);
  });

  it("does not match quotes by buyer contact name when company differs (KAN-247)", () => {
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "Bennett University",
          buyerName: "JUHI AGARWAL",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        {
          id: "party_juhi",
          legalName: "JUHI AGARWAL",
          tradeName: null,
          gstin: null,
          email: null,
        }
      )
    ).toBe(false);
  });

  it("matches quotes and leads for that client and ignores other companies", () => {
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "3a exports",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        client
      )
    ).toBe(true);
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "Other Traders",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        client
      )
    ).toBe(false);
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "",
          buyerGstin: "27aaaaa0000a1z5",
          buyerEmail: "",
          rfqPartyId: null,
        },
        client
      )
    ).toBe(true);
    expect(
      leadMatchesClient(
        { partyId: "party_3a", customerCompany: "", customerEmail: "" },
        client
      )
    ).toBe(true);
    expect(
      leadMatchesClient(
        {
          partyId: null,
          customerCompany: "3A Exports",
          customerEmail: "",
        },
        client
      )
    ).toBe(true);
    expect(
      leadMatchesClient(
        { partyId: "other", customerCompany: "Different Co", customerEmail: "" },
        client
      )
    ).toBe(false);
  });

  it("describes quote-based activity instead of Books ledger history", () => {
    expect(CLIENT_BOOKS_BALANCE_NOTE).toMatch(/quote/i);
    expect(CLIENT_BOOKS_BALANCE_NOTE).toMatch(/opening balance/i);
  });
});

describe("quoteActivitySummary", () => {
  it("returns null when all quotes are shown", () => {
    expect(quoteActivitySummary(13, 13)).toBeNull();
    expect(quoteActivitySummary(15, 13)).toBeNull();
  });

  it("returns a partial count label when more quotes exist than shown", () => {
    expect(quoteActivitySummary(12, 13)).toBe("Showing 12 of 13 quotes");
    expect(quoteActivitySummary(15, 20)).toBe("Showing 15 of 20 quotes");
  });

  it("returns null when there are no quotes", () => {
    expect(quoteActivitySummary(0, 0)).toBeNull();
  });
});
