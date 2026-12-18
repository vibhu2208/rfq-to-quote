import { describe, expect, it } from "vitest";
import { BUYER_GSTIN_MATCHES_SELLER_MESSAGE } from "@/lib/quote-buyer-gstin";
import {
  formatExportReadinessBlockedNotice,
  type ReadinessGap,
} from "@/lib/quote-readiness";

const hsnGap: ReadinessGap = {
  id: "hsn-0",
  message: "Line 1: Widget is missing a valid HSN",
  fix: "hsn",
  lineIndex: 0,
};

describe("formatExportReadinessBlockedNotice", () => {
  it("does not mention buyer company/address/state when buyer fields are filled", () => {
    const notice = formatExportReadinessBlockedNotice({
      blockingGaps: [hsnGap],
      missingBuyerGaps: [],
    });
    expect(notice).toBe(
      "Resolve the ready-to-send checklist, or acknowledge the gaps to continue."
    );
    expect(notice.toLowerCase()).not.toContain("buyer company");
    expect(notice.toLowerCase()).not.toContain("address");
    expect(notice.toLowerCase()).not.toContain("state are still required");
  });

  it("names only missing buyer fields for the PDF", () => {
    const notice = formatExportReadinessBlockedNotice({
      blockingGaps: [hsnGap],
      missingBuyerGaps: ["company name", "state"],
    });
    expect(notice).toBe(
      "Resolve the ready-to-send checklist, or acknowledge the gaps to continue. Still required for the PDF: company name, state."
    );
  });

  it("returns the invalid validity message when validity is blocking", () => {
    const notice = formatExportReadinessBlockedNotice({
      blockingGaps: [
        {
          id: "validity-invalid",
          message: "Validity must be a positive duration (e.g. 15 days)",
          fix: "terms",
        },
        hsnGap,
      ],
      missingBuyerGaps: ["address"],
    });
    expect(notice).toBe(
      "Validity must be a positive duration (e.g. 15 days)"
    );
  });

  it("returns the buyer GSTIN mismatch message when that gap is blocking", () => {
    const notice = formatExportReadinessBlockedNotice({
      blockingGaps: [
        {
          id: "buyer-gstin-matches-seller",
          message: BUYER_GSTIN_MATCHES_SELLER_MESSAGE,
          fix: "buyer",
        },
      ],
      missingBuyerGaps: [],
    });
    expect(notice).toBe(BUYER_GSTIN_MATCHES_SELLER_MESSAGE);
    expect(notice.toLowerCase()).toContain("gstin");
  });
});