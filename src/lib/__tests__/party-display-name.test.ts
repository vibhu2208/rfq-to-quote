import { describe, expect, it } from "vitest";
import { partyClientDisplay } from "@/lib/party-display-name";

describe("partyClientDisplay", () => {
  it("shows trade name when legal name is a GSTIN", () => {
    const display = partyClientDisplay({
      legalName: "09AALCT9919K1ZR",
      tradeName: "Example Industries Pvt Ltd",
      code: "C-0003",
    });
    expect(display.primary).toBe("Example Industries Pvt Ltd");
    expect(display.secondary).toBe("09AALCT9919K1ZR");
  });

  it("falls back to client id when only GSTIN is known", () => {
    const display = partyClientDisplay({
      legalName: "09AALCT9919K1ZR",
      sourceClientId: "C-0003",
    });
    expect(display.primary).toBe("Client C-0003");
    expect(display.secondary).toBe("09AALCT9919K1ZR");
  });
});