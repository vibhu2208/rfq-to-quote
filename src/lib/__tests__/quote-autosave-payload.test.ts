/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  buildKeepalivePatchBody,
  lineItemsWithFocusedInput,
  liveQuoteTotalsFromLines,
} from "@/lib/quote-autosave-payload";
import { buildQuoteHydrationBaseline } from "@/lib/quote-save-patch";

const baseForm = {
  lineItems: [
    { qty: 2, unitPrice: 100, taxRate: 18, discountPercent: 0 },
  ],
  withGst: true,
  buyerState: "Delhi",
  gstMode: "AUTO" as const,
  deliveryCharge: 0,
  discountPercent: 0,
  discountAmount: 0,
  otherTaxAmount: 0,
  manualOverrides: {},
  subtotal: 0,
  gstAmount: 0,
};

describe("lineItemsWithFocusedInput", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("does not copy an invalid focused tax draft into autosave lines", () => {
    document.body.innerHTML = `
      <table id="quote-line-table">
        <tbody>
          <tr>
            <td>
              <input data-line-field="tax-0" value="250" />
            </td>
          </tr>
        </tbody>
      </table>
    `;
    const input = document.querySelector("input") as HTMLInputElement;
    input.focus();
    const lines = [
      { qty: 1, unitPrice: 100, taxRate: 18, discountPercent: 0 },
    ];
    const merged = lineItemsWithFocusedInput(lines);
    expect(merged[0].taxRate).toBe(18);
  });
});

describe("liveQuoteTotalsFromLines", () => {
  it("recomputes totals immediately from line discount, not stale manual subtotal", () => {
    const withHighDisc = {
      ...baseForm,
      lineItems: [{ qty: 2, unitPrice: 100, taxRate: 18, discountPercent: 75 }],
    };
    const withLowDisc = {
      ...withHighDisc,
      lineItems: [{ qty: 2, unitPrice: 100, taxRate: 18, discountPercent: 10 }],
      manualOverrides: {},
    };
    const discounted = liveQuoteTotalsFromLines(withHighDisc, "Delhi");
    const lightDiscount = liveQuoteTotalsFromLines(withLowDisc, "Delhi");
    expect(discounted.subtotal).toBeLessThan(lightDiscount.subtotal);
    expect(discounted.grandTotal).toBeLessThan(lightDiscount.grandTotal);
    expect(discounted.subtotal).toBe(50);
    expect(lightDiscount.subtotal).toBe(180);
  });
});

describe("buildKeepalivePatchBody", () => {
  it("includes the latest editor values for an unload flush", () => {
    const ack = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      termsText: "payment|validity|delivery",
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 75 }],
      subtotal: 25,
      gstAmount: 4.5,
      grandTotal: 29.5,
    });
    const latest = buildQuoteHydrationBaseline({
      ...ack,
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 10 }],
      subtotal: 90,
      gstAmount: 16.2,
      grandTotal: 106.2,
    });
    const patch = buildKeepalivePatchBody(ack, latest);
    expect(patch).not.toBeNull();
    expect(
      (patch!.lineItems as { discountPercent: number }[])[0].discountPercent
    ).toBe(10);
    expect(patch!.subtotal).toBe(90);
    expect(patch!.grandTotal).toBe(106.2);
  });
});