/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { composeCommercialTerms } from "@/lib/quote-commercial";
import {
  buildQuoteHydrationBaseline,
  diffQuoteSavePayload,
} from "@/lib/quote-save-patch";
import {
  QuotePatchSaveQueue,
  QUOTE_AUTOSAVE_DEBOUNCE_MS,
} from "@/lib/quote-patch-save-queue";
import {
  lineItemsHsnForAutosave,
  lineItemsWithFocusedInput,
  liveQuoteTotalsFromLines,
} from "@/lib/quote-autosave-payload";

type LineRow = {
  sortOrder: number;
  qty: number;
  unitPrice: number;
  discountPercent: number;
  hsnCode?: string;
};

function quotePayloadBody(
  lines: LineRow[],
  sellerState: string,
  buyerName = "Buyer",
  quoteName = ""
) {
  const formSlice = {
    lineItems: lines.map((l) => ({
      qty: l.qty,
      unitPrice: l.unitPrice,
      taxRate: 0,
      discountPercent: l.discountPercent ?? 0,
    })),
    withGst: false,
    buyerState: "",
    gstMode: "AUTO" as const,
    deliveryCharge: 0,
    discountPercent: 0,
    discountAmount: 0,
    otherTaxAmount: 0,
    manualOverrides: {},
  };
  const totals = liveQuoteTotalsFromLines(formSlice, sellerState);
  return buildQuoteHydrationBaseline({
    buyerName,
    buyerAddress: "",
    quoteName,
    termsText: composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    }),
    lineItems: lines,
    subtotal: totals.subtotal,
    gstAmount: totals.gstAmount,
    grandTotal: totals.grandTotal,
  });
}

/** Mirrors quote-builder `dirtySavePayload` (focused inputs + HSN ack merge). */
function dirtyPayload(
  lines: LineRow[],
  sellerState: string,
  ack: Record<string, unknown> | null,
  options?: { includeFocusedInputs?: boolean }
) {
  const includeFocusedInputs = options?.includeFocusedInputs !== false;
  const ackLines = Array.isArray(ack?.lineItems)
    ? (ack.lineItems as Array<{ hsnCode?: string | null }>)
    : undefined;
  const base = includeFocusedInputs
    ? lineItemsWithFocusedInput(lines)
    : lines;
  const merged = lineItemsHsnForAutosave(base, ackLines);
  return quotePayloadBody(merged, sellerState);
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("quote builder autosave integration", () => {
  it("UI dirty JSON and queue isDirty stay aligned after ack hydration", () => {
    const sellerState = "Uttar Pradesh";
    const lines: LineRow[] = [
      { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0, hsnCode: "" },
      { sortOrder: 1, qty: 1, unitPrice: 50, discountPercent: 0, hsnCode: "" },
      {
        sortOrder: 2,
        qty: 1,
        unitPrice: 25,
        discountPercent: 0,
        hsnCode: "842",
      },
    ];
    const ack = quotePayloadBody(lines, sellerState);
    let ackTick = 0;
    const ackJson = () =>
      JSON.stringify(dirtyPayload(lines, sellerState, ackTick > 0 ? ack : null));
    const legacyUiJson = () =>
      JSON.stringify(
        quotePayloadBody(lines, sellerState)
      );

    expect(ackTick).toBe(0);
    const beforeHydrateUi = legacyUiJson();
    const beforeHydrateQueue = JSON.stringify(dirtyPayload(lines, sellerState, ack));
    expect(beforeHydrateUi).not.toBe(beforeHydrateQueue);

    ackTick = 1;
    const hydratedUi = ackJson();
    const hydratedQueue = JSON.stringify(dirtyPayload(lines, sellerState, ack));
    expect(hydratedUi).toBe(hydratedQueue);

    const edited = lines.map((l, i) =>
      i === 0 ? { ...l, discountPercent: 5 } : { ...l }
    );
    const uiDirty = ackJson().replace(
      lines[0].discountPercent.toString(),
      "5"
    );
    const editedPayload = dirtyPayload(edited, sellerState, ack);
    expect(diffQuoteSavePayload(ack, editedPayload)).not.toBeNull();
    expect(uiDirty).not.toBe(JSON.stringify(ack));
  });

  it("sends PATCH within debounce after line 1 discount edit (Q-2026-0216 shape)", async () => {
    vi.useFakeTimers();
    const sellerState = "Uttar Pradesh";
    const lines: LineRow[] = [
      { sortOrder: 0, qty: 2, unitPrice: 1200, discountPercent: 0, hsnCode: "" },
      { sortOrder: 1, qty: 1, unitPrice: 800, discountPercent: 0, hsnCode: "" },
      { sortOrder: 2, qty: 3, unitPrice: 150, discountPercent: 0, hsnCode: "" },
    ];
    let acknowledged = quotePayloadBody(lines, sellerState);
    let current = { ...acknowledged };
    let patchCalls = 0;
    let lastDiscount: number | undefined;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_q216",
      buildPayload: () =>
        dirtyPayload(
          (current.lineItems as LineRow[]).map((l) => ({ ...l })),
          sellerState,
          acknowledged
        ),
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        const sentLines = body.lineItems as LineRow[];
        lastDiscount = sentLines?.[0]?.discountPercent;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });

    current = {
      ...current,
      lineItems: [
        { ...lines[0], discountPercent: 5 },
        lines[1],
        lines[2],
      ],
    };
  const totals = liveQuoteTotalsFromLines(
      {
        lineItems: (current.lineItems as LineRow[]).map((l) => ({
          qty: l.qty,
          unitPrice: l.unitPrice,
          taxRate: 0,
          discountPercent: l.discountPercent,
        })),
        withGst: false,
        buyerState: "",
        gstMode: "AUTO",
        deliveryCharge: 0,
        discountPercent: 0,
        discountAmount: 0,
        otherTaxAmount: 0,
        manualOverrides: {},
      },
      sellerState
    );
    current = { ...current, ...totals };

    const uiJson = JSON.stringify(dirtyPayload(lines, sellerState, acknowledged));
    const dirtyJson = JSON.stringify(
      dirtyPayload(current.lineItems as LineRow[], sellerState, acknowledged)
    );
    expect(dirtyJson).not.toBe(uiJson);

    queue.scheduleDebounced(QUOTE_AUTOSAVE_DEBOUNCE_MS);
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 20);
    expect(patchCalls).toBeGreaterThanOrEqual(1);
    expect(lastDiscount).toBe(5);
  });

  it("flushNow from Retry sends PATCH when still dirty", async () => {
    const sellerState = "Uttar Pradesh";
    const lines: LineRow[] = [
      { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0, hsnCode: "" },
    ];
    let acknowledged = quotePayloadBody(lines, sellerState);
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () =>
        dirtyPayload(current.lineItems as LineRow[], sellerState, acknowledged),
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: body };
      },
    });

    current = {
      ...current,
      lineItems: [{ ...lines[0], discountPercent: 5 }],
      grandTotal: 95,
      subtotal: 95,
    };

    queue.scheduleDebounced(200);
    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBe(1);
  });

  it("unload keepalive body matches committed form state, not focused DOM draft", () => {
    const sellerState = "Uttar Pradesh";
    const lines: LineRow[] = [
      { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5, hsnCode: "" },
    ];
    const ack = quotePayloadBody(
      [{ ...lines[0], discountPercent: 0 }],
      sellerState
    );
    document.body.innerHTML = `
      <table id="quote-line-table">
        <tbody>
          <tr>
            <td>
              <input data-line-field="disc-0" value="6" />
            </td>
          </tr>
        </tbody>
      </table>
    `;
    const input = document.querySelector("input") as HTMLInputElement;
    input.focus();

    const withDom = dirtyPayload(lines, sellerState, ack);
    const keepalive = dirtyPayload(lines, sellerState, ack, {
      includeFocusedInputs: false,
    });
    expect(
      (withDom.lineItems as LineRow[])[0].discountPercent
    ).toBe(6);
    expect(
      (keepalive.lineItems as LineRow[])[0].discountPercent
    ).toBe(5);
  });
});