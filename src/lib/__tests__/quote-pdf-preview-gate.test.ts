import { describe, expect, it } from "vitest";
import {
  assertBuyerReadyForExport,
  BuyerRequiredError,
} from "@/lib/quote-buyer-required";

describe("PDF preview buyer gate", () => {
  it("skips buyer readiness when preview mode is set", () => {
    expect(() =>
      assertBuyerReadyForExport(
        { buyerCompany: "", buyerAddress: "", buyerState: "" },
        { skipGate: true }
      )
    ).not.toThrow();
  });

  it("still enforces buyer readiness for export", () => {
    expect(() =>
      assertBuyerReadyForExport({
        buyerCompany: "",
        buyerAddress: "1 Main",
        buyerState: "Maharashtra",
      })
    ).toThrow(BuyerRequiredError);
  });
});