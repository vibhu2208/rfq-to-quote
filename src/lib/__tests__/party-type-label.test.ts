import { describe, expect, it } from "vitest";
import { formatPartyTypeLabel } from "@/lib/party-type-label";

describe("formatPartyTypeLabel", () => {
  it("maps Unregister to Unregistered case-insensitively", () => {
    expect(formatPartyTypeLabel("Unregister")).toBe("Unregistered");
    expect(formatPartyTypeLabel("unregister")).toBe("Unregistered");
    expect(formatPartyTypeLabel(" UNREGISTER ")).toBe("Unregistered");
  });

  it("passes through other types unchanged", () => {
    expect(formatPartyTypeLabel("Dealer")).toBe("Dealer");
    expect(formatPartyTypeLabel("")).toBe("");
    expect(formatPartyTypeLabel(null)).toBe("");
  });
});