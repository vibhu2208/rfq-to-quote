import { describe, expect, it } from "vitest";
import { partyClientDisplay, partyDisplayName } from "@/lib/party-display-name";

describe("partyClientDisplay", () => {
  it("prefers trade name over a GSTIN-shaped legal name", () => {
    const row = partyClientDisplay({
      legalName: "22AAAAA0000A1Z5",
      tradeName: "Acme Networks",
      gstin: "22AAAAA0000A1Z5",
    });
    expect(row.primary).toBe("Acme Networks");
    expect(row.secondary).toBe("22AAAAA0000A1Z5");
  });

  it("uses verified legal name when legal name is a GSTIN", () => {
    expect(
      partyDisplayName({
        legalName: "22AAAAA0000A1Z5",
        gstinLegalName: "Acme Networks Pvt Ltd",
        gstin: "22AAAAA0000A1Z5",
      })
    ).toBe("Acme Networks Pvt Ltd");
  });

  it("prefers trade name over Client C- placeholder legal name", () => {
    expect(
      partyDisplayName({
        legalName: "Client C-0003",
        tradeName: "Sterling Industries",
        code: "C-0003",
      })
    ).toBe("Sterling Industries");
  });

  it("falls back to GSTIN only when no other label exists", () => {
    expect(
      partyDisplayName({
        legalName: "22AAAAA0000A1Z5",
        gstin: "22AAAAA0000A1Z5",
      })
    ).toBe("22AAAAA0000A1Z5");
  });
});