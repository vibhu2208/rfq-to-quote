import { describe, expect, it } from "vitest";
import { validateBuyerDetails } from "@/lib/quote-buyer-fields";
import {
  buyerGstinFetchLengthHintVisible,
  buyerGstinFormatError,
  buyerGstinStateMismatch,
  buyerStateFromGstin,
} from "@/lib/quote-buyer-gstin";
import {
  buildQuoteHydrationBaseline,
  diffQuoteSavePayload,
  mergeQuotePatchAcknowledgement,
} from "@/lib/quote-save-patch";
import { executeQuotePatch } from "@/lib/quote-patch-save-queue";

describe("KAN-303 buyer GSTIN validation", () => {
  it("allows blank GSTIN and rejects INVALID123", () => {
    expect(buyerGstinFormatError("")).toBeNull();
    expect(buyerGstinFormatError("INVALID123")).toMatch(/15-character/i);
    expect(buyerGstinFormatError("27AAAAA0000A1Z5")).toMatch(/check digit/i);
    const errors = validateBuyerDetails({
      buyerCompany: "Acme",
      buyerState: "Uttar Pradesh",
      buyerAddress: "1 Road",
      buyerGstin: "INVALID123",
    });
    expect(errors.buyerGstin).toMatch(/15-character/i);
  });

  it("hides the fetch-length hint once GSTIN has 15 characters", () => {
    expect(
      buyerGstinFetchLengthHintVisible({
        trimmedLength: 14,
        hasGstinMessage: false,
        hasFormatError: false,
      })
    ).toBe(true);
    expect(
      buyerGstinFetchLengthHintVisible({
        trimmedLength: 15,
        hasGstinMessage: false,
        hasFormatError: false,
      })
    ).toBe(false);
    expect(
      buyerGstinFetchLengthHintVisible({
        trimmedLength: 10,
        hasGstinMessage: true,
        hasFormatError: false,
      })
    ).toBe(false);
  });

  it("flags GSTIN state vs buyer state mismatch and resolves align target", () => {
    const gstin = "27AABCU9603R1ZX";
    const mismatch = buyerGstinStateMismatch(gstin, "Uttar Pradesh");
    expect(mismatch).toEqual({
      gstinState: "Maharashtra",
      buyerState: "Uttar Pradesh",
    });
    expect(buyerStateFromGstin(gstin)).toBe("Maharashtra");
    expect(buyerGstinStateMismatch(gstin, "Maharashtra")).toBeNull();
  });
});

describe("KAN-291 quote date PATCH acknowledgement", () => {
  it("advances ack for consecutive quoteDate edits like autosave", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      quoteDate: "2026-01-01",
      lineItems: [],
      subtotal: 0,
      grandTotal: 0,
    });
    let dbQuoteDate = "2026-01-01";
    let version = 1;

    const runPatch = async (quoteDate: string) => {
      const current = buildQuoteHydrationBaseline({
        ...acknowledged,
        quoteDate,
      });
      const result = await executeQuotePatch({
        acknowledged,
        current,
        patch: async (body) => {
          if (typeof body.quoteDate === "string") {
            dbQuoteDate = body.quoteDate;
          }
          version += 1;
          return {
            ok: true,
            saved: {
              ...acknowledged,
              quoteDate: dbQuoteDate,
              version,
            },
          };
        },
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        acknowledged = result.nextAck;
      }
    };

    await runPatch("2026-01-15");
    expect(acknowledged.quoteDate).toBe("2026-01-15");
    await runPatch("2026-01-20");
    expect(acknowledged.quoteDate).toBe("2026-01-20");
    expect(
      diffQuoteSavePayload(
        acknowledged,
        buildQuoteHydrationBaseline({ ...acknowledged, quoteDate: "2026-01-20" })
      )
    ).toBeNull();
    expect(
      mergeQuotePatchAcknowledgement(
        buildQuoteHydrationBaseline({
          buyerName: "Buyer",
          quoteDate: "2026-01-01",
          lineItems: [],
          subtotal: 0,
          grandTotal: 0,
        }),
        { quoteDate: "2026-01-15" },
        buildQuoteHydrationBaseline({
          buyerName: "Buyer",
          quoteDate: "2026-01-20",
          lineItems: [],
          subtotal: 0,
          grandTotal: 0,
        }),
        { quoteDate: "2026-01-15" }
      ).quoteDate
    ).toBe("2026-01-15");
  });
});