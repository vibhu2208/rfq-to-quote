import { describe, expect, it } from "vitest";
import {
  dedupeQuoteBuyerAddress,
  formatQuoteBuyerAddressParts,
  resolveQuoteBuyerDisplay,
} from "@/lib/quote-buyer-address";

const Q0151_ADDRESS =
  "17km STONE NH-19 MATHURA DELHI ROAD, P.O CHAUMUHAN MATHURA - 281406, Mathura, Uttar Pradesh, 281406";

describe("formatQuoteBuyerAddressParts", () => {
  it("does not append city, PIN, or state already present in addressLine1", () => {
    expect(
      formatQuoteBuyerAddressParts({
        addressLine1:
          "17km STONE NH-19 MATHURA DELHI ROAD, P.O CHAUMUHAN MATHURA - 281406",
        city: "Mathura",
        state: "Uttar Pradesh",
        postalCode: "281406",
      })
    ).toBe(
      "17km STONE NH-19 MATHURA DELHI ROAD, P.O CHAUMUHAN MATHURA - 281406, Uttar Pradesh"
    );
  });

  it("keeps separate city, state, and PIN when addressLine1 has none of them", () => {
    expect(
      formatQuoteBuyerAddressParts({
        addressLine1: "42 Industrial Estate",
        city: "Indore",
        state: "Madhya Pradesh",
        postalCode: "452001",
      })
    ).toBe("42 Industrial Estate, Indore, Madhya Pradesh, 452001");
  });
});

describe("dedupeQuoteBuyerAddress", () => {
  it("strips redundant trailing city, state, and PIN segments (Q-2026-0151)", () => {
    expect(dedupeQuoteBuyerAddress(Q0151_ADDRESS)).toBe(
      "17km STONE NH-19 MATHURA DELHI ROAD, P.O CHAUMUHAN MATHURA - 281406, Uttar Pradesh"
    );
  });
});

describe("resolveQuoteBuyerDisplay", () => {
  it("dedupes stored buyerAddress and omits duplicate buyerState on the contact line (Q-2026-0151)", () => {
    const { buyerAddress, buyerContact } = resolveQuoteBuyerDisplay({
      buyerAddress: Q0151_ADDRESS,
      buyerState: "Uttar Pradesh",
      buyerPhone: "9876543210",
      buyerGstin: "09ABCDE1234F1Z5",
    });

    expect(buyerAddress).toBe(
      "17km STONE NH-19 MATHURA DELHI ROAD, P.O CHAUMUHAN MATHURA - 281406, Uttar Pradesh"
    );
    expect(buyerAddress.match(/mathura/gi)?.length).toBe(2);
    expect(buyerAddress.match(/281406/g)?.length).toBe(1);
    expect(buyerAddress.match(/uttar pradesh/gi)?.length).toBe(1);
    expect(buyerContact.lead).toBe("M: 9876543210");
    expect(buyerContact.lead).not.toMatch(/Uttar Pradesh/i);
    expect(buyerContact.gstin).toBe("09ABCDE1234F1Z5");
  });

  it("still shows buyerState on the contact line when the address is empty", () => {
    const { buyerAddress, buyerContact } = resolveQuoteBuyerDisplay({
      buyerAddress: "",
      buyerState: "Gujarat",
      buyerPhone: "",
      buyerGstin: "",
    });
    expect(buyerAddress).toBe("");
    expect(buyerContact.lead).toBe("Gujarat");
  });

  it("still shows buyerState on the contact line when the address does not mention the state", () => {
    const { buyerContact } = resolveQuoteBuyerDisplay({
      buyerAddress: "Plot 7, GIDC Vapi",
      buyerState: "Gujarat",
      buyerPhone: "9000000001",
      buyerGstin: "",
    });
    expect(buyerContact.lead).toBe("Gujarat  M: 9000000001");
  });
});