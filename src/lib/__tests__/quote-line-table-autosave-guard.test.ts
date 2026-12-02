/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, afterEach } from "vitest";
import {
  lineItemsHsnForAutosave,
  quoteLineTableBlocksAutosave,
} from "@/lib/quote-autosave-payload";
import { diffQuoteSavePayload, buildQuoteHydrationBaseline } from "@/lib/quote-save-patch";
import { executeQuotePatch } from "@/lib/quote-patch-save-queue";

describe("quoteLineTableBlocksAutosave", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("does not block when a reverted discount blur left a stale error off-focus", () => {
    document.body.innerHTML = `
      <table id="quote-line-table">
        <tbody>
          <tr>
            <td>
              <input data-line-field="disc-0" aria-invalid="true" value="0" />
              <p>Discount cannot be negative</p>
            </td>
          </tr>
        </tbody>
      </table>
    `;
    expect(quoteLineTableBlocksAutosave([{ hsnCode: "8421" }])).toBe(false);
  });

  it("blocks when the focused discount draft is invalid", () => {
    document.body.innerHTML = `
      <table id="quote-line-table">
        <tbody>
          <tr>
            <td>
              <input data-line-field="disc-0" aria-invalid="true" value="-3" />
            </td>
          </tr>
        </tbody>
      </table>
    `;
    const input = document.querySelector("input") as HTMLInputElement;
    input.focus();
    expect(quoteLineTableBlocksAutosave([{ hsnCode: "8421" }])).toBe(true);
  });

  it("does not block autosave for blank or malformed HSN on other lines", () => {
    expect(
      quoteLineTableBlocksAutosave(
        [{ hsnCode: "" }, { hsnCode: "842" }, { hsnCode: "" }],
        { showHsn: true }
      )
    ).toBe(false);
    expect(quoteLineTableBlocksAutosave([{ hsnCode: "8421" }], { showHsn: true })).toBe(
      false
    );
  });
});

describe("lineItemsHsnForAutosave", () => {
  it("drops malformed HSN from payloads while keeping other line edits", () => {
    const lines = lineItemsHsnForAutosave(
      [
        { hsnCode: "", qty: 2, discountPercent: 5 },
        { hsnCode: "842", qty: 1 },
      ],
      [{ hsnCode: "" }, { hsnCode: "8421" }]
    );
    expect(lines[0].hsnCode).toBe("");
    expect(lines[0].discountPercent).toBe(5);
    expect(lines[1].hsnCode).toBe("8421");
  });
});

describe("quote autosave with draft readiness gaps", () => {
  it("sends PATCH for a discount edit when other lines have blank HSN", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      buyerAddress: "",
      termsText: "Net 15||",
      lineItems: [
        { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0, hsnCode: "" },
        { sortOrder: 1, qty: 1, unitPrice: 50, discountPercent: 0, hsnCode: "" },
        { sortOrder: 2, qty: 1, unitPrice: 25, discountPercent: 0, hsnCode: "842" },
      ],
      subtotal: 175,
      grandTotal: 175,
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    current = {
      ...current,
      lineItems: [
        { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5, hsnCode: "" },
        { sortOrder: 1, qty: 1, unitPrice: 50, discountPercent: 0, hsnCode: "" },
        { sortOrder: 2, qty: 1, unitPrice: 25, discountPercent: 0, hsnCode: "842" },
      ],
      subtotal: 170,
      grandTotal: 170,
    };

    expect(
      quoteLineTableBlocksAutosave(
        [
          { hsnCode: "" },
          { hsnCode: "" },
          { hsnCode: "842" },
        ],
        { showHsn: true }
      )
    ).toBe(false);

    const first = await executeQuotePatch({
      acknowledged,
      current,
      patch: async (body) => {
        patchCalls += 1;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });
    expect(first.ok).toBe(true);
    expect(patchCalls).toBeGreaterThanOrEqual(1);
    expect(
      (acknowledged.lineItems as { discountPercent: number }[])[0].discountPercent
    ).toBe(5);

    patchCalls = 0;
    current = {
      ...current,
      lineItems: [
        { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 8, hsnCode: "" },
        { sortOrder: 1, qty: 1, unitPrice: 50, discountPercent: 0, hsnCode: "" },
        { sortOrder: 2, qty: 1, unitPrice: 25, discountPercent: 0, hsnCode: "842" },
      ],
      subtotal: 167,
      grandTotal: 167,
    };
    const second = await executeQuotePatch({
      acknowledged,
      current,
      patch: async (body) => {
        patchCalls += 1;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });
    expect(second.ok).toBe(true);
    expect(patchCalls).toBeGreaterThanOrEqual(1);
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });
});