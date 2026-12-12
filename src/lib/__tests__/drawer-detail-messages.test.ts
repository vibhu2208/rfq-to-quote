import { describe, expect, it } from "vitest";
import { quoteMayCarryNegotiationSignals } from "@/lib/leads/drawer-detail";

describe("drawer negotiation message targets", () => {
  it("flags quotes that need inbound message lookup", () => {
    expect(
      quoteMayCarryNegotiationSignals({
        status: "SENT",
        needsAssistance: false,
        lastBuyerReplyAt: null,
      })
    ).toBe(false);
    expect(
      quoteMayCarryNegotiationSignals({
        status: "UNDER_NEGOTIATION",
        needsAssistance: false,
        lastBuyerReplyAt: null,
      })
    ).toBe(true);
    expect(
      quoteMayCarryNegotiationSignals({
        status: "SENT",
        needsAssistance: true,
        lastBuyerReplyAt: null,
      })
    ).toBe(true);
  });
});