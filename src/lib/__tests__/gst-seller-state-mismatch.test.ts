import { describe, expect, it } from "vitest";
import {
  sellerGstinStateMismatch,
  sellerGstinStateMismatchMessage,
} from "@/lib/gst-seller-state-mismatch";

describe("sellerGstinStateMismatch", () => {
  it("returns null when GSTIN prefix matches configured seller state name", () => {
    expect(
      sellerGstinStateMismatch("27AABCU9603R1ZX", "Maharashtra")
    ).toBeNull();
  });

  it("flags mismatch between GSTIN state code and configured seller state", () => {
    const mismatch = sellerGstinStateMismatch(
      "09AANPA0445N1ZK",
      "Maharashtra"
    );
    expect(mismatch).toMatchObject({
      gstinStateCode: "09",
      gstinStateName: "Uttar Pradesh",
      configuredSellerState: "Maharashtra",
      configuredStateCode: "27",
    });
    expect(sellerGstinStateMismatchMessage(mismatch!)).toMatch(/CGST \+ SGST/i);
    expect(sellerGstinStateMismatchMessage(mismatch!)).toMatch(/IGST/i);
  });

  it("ignores unknown GSTIN prefix or blank seller state", () => {
    expect(sellerGstinStateMismatch("99AAAAA0000A1Z5", "Maharashtra")).toBeNull();
    expect(sellerGstinStateMismatch("27AABCU9603R1ZX", "")).toBeNull();
  });
});