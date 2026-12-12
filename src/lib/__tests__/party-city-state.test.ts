import { describe, expect, it } from "vitest";
import { formatPartyCityState } from "@/lib/party-city-state";

describe("formatPartyCityState", () => {
  it("omits placeholder dashes and empty parts", () => {
    expect(formatPartyCityState("-", "-")).toBe("—");
    expect(formatPartyCityState("—", "—")).toBe("—");
    expect(formatPartyCityState("-", "—")).toBe("—");
  });

  it("joins real city and state values", () => {
    expect(formatPartyCityState("Agra", "")).toBe("Agra");
    expect(formatPartyCityState("", "UP")).toBe("UP");
    expect(formatPartyCityState("Agra", "Uttar Pradesh")).toBe("Agra, Uttar Pradesh");
  });
});