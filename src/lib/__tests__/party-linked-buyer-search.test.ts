import { describe, expect, it } from "vitest";
import { pickDistinctBuyerAlias } from "@/lib/party-linked-buyer-search";

describe("pickDistinctBuyerAlias (KAN-297)", () => {
  it("returns a quote buyer company name that is not on the party master", () => {
    const alias = pickDistinctBuyerAlias(
      {
        legalName: "Client C-0003",
        tradeName: null,
        gstinLegalName: null,
      },
      ["QA GST Co", "QA GST Co", "Client C-0003"]
    );
    expect(alias).toBe("QA GST Co");
  });

  it("returns null when buyer names only repeat master fields", () => {
    expect(
      pickDistinctBuyerAlias(
        { legalName: "Acme Pvt Ltd", tradeName: "Acme", gstinLegalName: null },
        ["Acme", "ACME PVT LTD"]
      )
    ).toBeNull();
  });
});