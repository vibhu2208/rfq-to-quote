/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, afterEach } from "vitest";
import { quoteLineTableBlocksAutosave } from "@/lib/quote-autosave-payload";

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

  it("blocks invalid HSN lengths from current line values", () => {
    expect(quoteLineTableBlocksAutosave([{ hsnCode: "842" }], { showHsn: true })).toBe(
      true
    );
    expect(quoteLineTableBlocksAutosave([{ hsnCode: "8421" }], { showHsn: true })).toBe(
      false
    );
  });
});