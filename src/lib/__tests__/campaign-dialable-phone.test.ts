import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_INVALID_PHONE_SKIP_REASON,
  isDialableIndianPhone,
  normalizeDialableIndianPhone,
} from "@/lib/campaigns/campaign-dialable-phone";

describe("campaign dialable phone (KAN-302)", () => {
  it("accepts 10-digit Indian numbers", () => {
    expect(normalizeDialableIndianPhone("9876543210")).toBe("9876543210");
    expect(isDialableIndianPhone("+91 98765 43210")).toBe(true);
  });

  it("accepts E.164 91 + 10 digits", () => {
    expect(normalizeDialableIndianPhone("919876543210")).toBe("9876543210");
  });

  it("rejects 13–15 digit garbage strings", () => {
    expect(normalizeDialableIndianPhone("1234567890123")).toBeNull();
    expect(normalizeDialableIndianPhone("123456789012345")).toBeNull();
    expect(CAMPAIGN_INVALID_PHONE_SKIP_REASON).toMatch(/invalid/i);
  });
});