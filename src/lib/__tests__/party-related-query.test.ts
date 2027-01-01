import { describe, expect, it } from "vitest";
import { quoteMatchesClient } from "@/lib/client-related";
import { buildPartyQuoteWhere, partyMatchNames } from "@/lib/party-related-query";

const glaParty = {
  id: "party_gla_171007",
  legalName: "GLA UNIVERSITY",
  tradeName: null as string | null,
  gstin: "09AAGFG6661D1Z9",
  gstinLegalName: "GLA UNIVERSITY",
  email: "procurement@gla.example",
};

describe("party related quote query", () => {
  it("includes names from gstin legal name", () => {
    expect(partyMatchNames(glaParty)).toContain("GLA UNIVERSITY");
  });

  it("matches quotes on linked leads, buyer fields, and gstin (GLA UNIVERSITY shape)", () => {
    const where = buildPartyQuoteWhere(glaParty);
    expect(where.OR).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rfq: expect.objectContaining({
            is: expect.objectContaining({
              OR: expect.arrayContaining([
                { partyId: glaParty.id },
                { customerCompany: { equals: "GLA UNIVERSITY", mode: "insensitive" } },
              ]),
            }),
          }),
        }),
        { buyerCompany: { equals: "GLA UNIVERSITY", mode: "insensitive" } },
        { buyerGstin: { equals: glaParty.gstin, mode: "insensitive" } },
      ])
    );

    expect(
      quoteMatchesClient(
        {
          buyerCompany: "GLA UNIVERSITY",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        glaParty
      )
    ).toBe(true);

    expect(
      quoteMatchesClient(
        {
          buyerCompany: "",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        glaParty
      )
    ).toBe(false);
  });

  it("does not attribute quotes by buyer contact name alone (Bennett / Juhi shape)", () => {
    const juhiParty = {
      id: "party_juhi",
      legalName: "JUHI AGARWAL",
      tradeName: null as string | null,
      gstin: null as string | null,
      gstinLegalName: null as string | null,
      email: null as string | null,
    };
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "Bennett University",
          buyerName: "JUHI AGARWAL",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        juhiParty
      )
    ).toBe(false);
    const where = buildPartyQuoteWhere(juhiParty);
    expect(where.OR).toEqual(
      expect.arrayContaining([
        {
          AND: [
            { buyerName: { equals: "JUHI AGARWAL", mode: "insensitive" } },
            expect.objectContaining({
              OR: expect.arrayContaining([
                { buyerCompany: { equals: "", mode: "insensitive" } },
              ]),
            }),
          ],
        },
      ])
    );
    expect(
      quoteMatchesClient(
        {
          buyerCompany: "",
          buyerName: "JUHI AGARWAL",
          buyerGstin: "",
          buyerEmail: "",
          rfqPartyId: null,
        },
        juhiParty
      )
    ).toBe(true);
  });
});