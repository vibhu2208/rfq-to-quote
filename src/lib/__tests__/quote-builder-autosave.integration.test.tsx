/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QuoteBuilder, type QuoteFormState } from "@/components/quote-builder";
import { ToastProvider } from "@/components/app-toast";
import type { QuotePreviewCompany } from "@/components/quote-preview";
import { composeCommercialTerms } from "@/lib/quote-commercial";
import { defaultQuoteTerms, quoteIntro } from "@/lib/quote-format";
import { QUOTE_AUTOSAVE_DEBOUNCE_MS } from "@/lib/quote-patch-save-queue";
import {
  QUOTE_UNLOAD_SAVE_MARKER_KEY,
  QUOTE_UNLOAD_SAVE_MAX_AGE_MS,
} from "@/lib/quote-unload-save-marker";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const company: QuotePreviewCompany = {
  name: "Transoft Infotech",
  address: "Agra",
  gstin: "09TEST1234A1Z5",
  email: "sales@test.example",
  phone: "0562-4004458",
  paymentTerms: "Against Delivery",
  sellerState: "Uttar Pradesh",
};

function draftQuote(): QuoteFormState {
  return {
    id: "quote_integration",
    quoteNumber: "Q-2026-0216",
    quoteName: "",
    buyerName: "Buyer",
    buyerCompany: "Co",
    buyerEmail: "",
    buyerPhone: "",
    buyerState: "Uttar Pradesh",
    buyerAddress: "",
    buyerGstin: "",
    withGst: false,
    showHsn: true,
    showUnit: true,
    gstMode: "AUTO",
    deliveryCharge: 0,
    discountPercent: 0,
    discountAmount: 0,
    otherTaxAmount: 0,
    otherTaxLabel: "",
    notes: "",
    quoteDate: "2026-02-01",
    introText: quoteIntro(company.name),
    termsText: defaultQuoteTerms(company.paymentTerms),
    closingText: "",
    status: "DRAFT",
    version: 1,
    serverUpdatedAt: "2026-02-01T10:00:00.000Z",
    manualOverrides: {},
    lineItems: [
      {
        key: "line-a",
        productId: null,
        description: "Item A",
        aliasName: "Item A",
        qty: 2,
        unit: "NOS",
        unitPrice: 1200,
        discountPercent: 0,
        taxRate: 0,
        hsnCode: "",
      },
      {
        key: "line-b",
        productId: null,
        description: "Item B",
        aliasName: "Item B",
        qty: 1,
        unitPrice: 800,
        unit: "NOS",
        discountPercent: 0,
        taxRate: 0,
        hsnCode: "",
      },
    ],
  };
}

function lineDiscountInput(lineIdx = 0): HTMLInputElement {
  const input = document.querySelector(
    `#quote-line-table [data-line-field="disc-${lineIdx}"]`
  );
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`Missing discount input disc-${lineIdx}`);
  }
  return input;
}

function quoteNameInput(): HTMLInputElement {
  const inputs = screen.getAllByLabelText(/quote name/i);
  const input = inputs[0];
  if (!(input instanceof HTMLInputElement)) {
    throw new Error("Missing quote name input");
  }
  return input;
}

function renderBuilder(initial = draftQuote()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <QuoteBuilder
          initial={initial}
          sellerState="Uttar Pradesh"
          company={company}
        />
      </ToastProvider>
    </QueryClientProvider>
  );
}

function renderNewQuoteBuilder() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <QuoteBuilder sellerState="Uttar Pradesh" company={company} />
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe("QuoteBuilder autosave", () => {
  const fetchMock = vi.fn();

  function quoteCreatePosts() {
    return fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/api/quotes") &&
        (init as RequestInit | undefined)?.method === "POST"
    );
  }

  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/api/quotes/")) {
        return new Response(
          JSON.stringify({
            id: "quote_integration",
            version: 2,
            updatedAt: "2026-02-01T10:01:00.000Z",
            termsText: composeCommercialTerms({
              paymentTerms: "Against Delivery",
              validity: "",
              delivery: "",
              extra: [],
            }),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function expectSavedAfterOnePatch(edit: () => void) {
    renderBuilder();
    fetchMock.mockClear();
    edit();
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 50);
    await waitFor(() => {
      expect(screen.getByText("Saved")).toBeTruthy();
    });
    const patchCount = fetchMock.mock.calls.filter(
      ([, init]) => init?.method === "PATCH"
    ).length;
    expect(patchCount).toBe(1);
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 50);
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").length
    ).toBe(1);
  }

  it("marks Saved after one slim PATCH ack for line discount", async () => {
    await expectSavedAfterOnePatch(() => {
      const disc = lineDiscountInput(0);
      fireEvent.focus(disc);
      fireEvent.change(disc, { target: { value: "5" } });
      fireEvent.blur(disc);
    });
  });

  it("marks Saved after one slim PATCH ack for terms edit", async () => {
    await expectSavedAfterOnePatch(() => {
      const payment = screen.getByLabelText(/payment terms/i);
      fireEvent.change(payment, { target: { value: "Net 30 days" } });
    });
  });

  it("marks Saved after one slim PATCH ack for line add", async () => {
    await expectSavedAfterOnePatch(() => {
      fireEvent.click(screen.getByRole("button", { name: /duplicate line 1/i }));
    });
  });

  it("does not PATCH on fresh load without edits", async () => {
    renderBuilder();
    fetchMock.mockClear();
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 100);
    const patches = fetchMock.mock.calls.filter(
      ([, init]) => init?.method === "PATCH"
    );
    expect(patches).toHaveLength(0);
    // The save toast only appears for real saves.
    expect(screen.queryByText("Saved")).toBeNull();
  });

  it("PATCHes line discount after blur and debounce", async () => {
    renderBuilder();
    const disc = lineDiscountInput(0);
    fireEvent.focus(disc);
    fireEvent.change(disc, { target: { value: "5" } });
    fireEvent.blur(disc);

    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 50);

    await waitFor(() => {
      const patchCalls = fetchMock.mock.calls.filter(
        ([, init]) => init?.method === "PATCH"
      );
      expect(patchCalls.length).toBeGreaterThanOrEqual(1);
    });

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH"
    );
    expect(patchCall).toBeTruthy();
    const body = JSON.parse(String(patchCall?.[1]?.body));
    expect(body.lineItems?.[0]?.discountPercent).toBe(5);
  });

  it("Retry save sends PATCH when still dirty", async () => {
    let patchAttempts = 0;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        patchAttempts += 1;
        if (patchAttempts === 1) {
          return new Response(JSON.stringify({ error: "temporary" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      }
      return new Response(
        JSON.stringify({
          id: "quote_integration",
          version: 3,
          updatedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    renderBuilder();
    const disc = lineDiscountInput(0);
    fireEvent.focus(disc);
    fireEvent.change(disc, { target: { value: "7" } });
    fireEvent.blur(disc);

    const retry = await screen.findByRole("button", { name: /retry save/i });
    const beforeRetry = patchAttempts;
    fireEvent.click(retry);
    await vi.advanceTimersByTimeAsync(50);

    await waitFor(() => {
      expect(patchAttempts).toBeGreaterThan(beforeRetry);
    });
  });

  it("writes a sessionStorage marker when unload keepalive fires", () => {
    sessionStorage.clear();
    renderBuilder();
    fireEvent.change(quoteNameInput(), { target: { value: "Unload marker name" } });

    fetchMock.mockClear();
    window.dispatchEvent(new Event("pagehide"));

    const raw = sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY);
    expect(raw).toBeTruthy();
    const marker = JSON.parse(String(raw)) as { quoteId: string; ts: number };
    expect(marker.quoteId).toBe("quote_integration");
    expect(typeof marker.ts).toBe("number");
    expect(marker).not.toHaveProperty("payloadJson");
  });

  it("refreshes from GET after a fresh unload marker when server props lag", async () => {
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({ quoteId: "quote_integration", ts: Date.now() })
    );
    const stale = draftQuote();
    stale.lineItems[0]!.discountPercent = 0;

    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/api/quotes/") && init?.method !== "PATCH") {
        return new Response(
          JSON.stringify({
            ...stale,
            lineItems: stale.lineItems.map((li) => ({
              ...li,
              id: li.key,
              discountPercent: li.key === "line-a" ? 9 : li.discountPercent,
            })),
            version: 4,
            updatedAt: "2026-02-01T10:02:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "quote_integration",
          version: 4,
          updatedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    renderBuilder(stale);
    expect(lineDiscountInput(0).value).toBe("");

    await vi.advanceTimersByTimeAsync(2600);

    await waitFor(() => {
      expect(lineDiscountInput(0).value).toBe("9");
    });
  });

  it("keeps the quote editor header in normal document flow (not sticky)", () => {
    renderBuilder();
    const header = screen.getByTestId("quote-editor-header");
    expect(header.className).not.toMatch(/sticky/);
  });

  it("sends only one keepalive PATCH when pagehide and beforeunload both fire", () => {
    sessionStorage.clear();
    renderBuilder();
    fireEvent.change(quoteNameInput(), { target: { value: "Unload dedupe name" } });

    fetchMock.mockClear();
    window.dispatchEvent(new Event("pagehide"));
    const beforeUnload = new Event("beforeunload", { cancelable: true });
    Object.defineProperty(beforeUnload, "returnValue", {
      writable: true,
      value: "",
    });
    window.dispatchEvent(beforeUnload);

    const keepalivePatches = fetchMock.mock.calls.filter(([, init]) => {
      const initObj = init as RequestInit | undefined;
      return initObj?.method === "PATCH" && initObj.keepalive === true;
    });
    expect(keepalivePatches).toHaveLength(1);
  });

  it("does not throw with a fresh unload marker", async () => {
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({
        quoteId: "quote_integration",
        ts: Date.now(),
      })
    );
    expect(() => renderBuilder()).not.toThrow();
    await waitFor(() => {
      expect(lineDiscountInput(0).value).toBe("");
    });
    expect(sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY)).toBeNull();
  });

  it("clears unload marker on mount without showing Syncing for stale marker", async () => {
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({
        quoteId: "quote_integration",
        ts: Date.now() - QUOTE_UNLOAD_SAVE_MAX_AGE_MS - 50,
      })
    );
    renderBuilder();
    expect(sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY)).toBeNull();
    expect(screen.queryByText(/syncing latest/i)).toBeNull();
    await vi.advanceTimersByTimeAsync(2600);
    expect(screen.queryByText(/syncing latest/i)).toBeNull();
  });

  it("ignores unload marker for a different quote id", async () => {
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({
        quoteId: "other_quote",
        ts: Date.now(),
      })
    );
    renderBuilder();
    await waitFor(() => {
      expect(lineDiscountInput(0).value).toBe("");
    });
  });

  it("does not POST /api/quotes for pristine new quote after autosave debounce", async () => {
    renderNewQuoteBuilder();
    fetchMock.mockClear();
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 500);
    expect(quoteCreatePosts()).toHaveLength(0);
  });

  it("does not POST when pristine new quote unmounts (client navigation)", async () => {
    const view = renderNewQuoteBuilder();
    await vi.advanceTimersByTimeAsync(50);
    fetchMock.mockClear();
    view.unmount();
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 500);
    expect(quoteCreatePosts()).toHaveLength(0);
  });

  it("does not POST on beforeunload for pristine new quote", () => {
    renderNewQuoteBuilder();
    fetchMock.mockClear();
    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(quoteCreatePosts()).toHaveLength(0);
  });

  it("POSTs after user edits a pristine new quote", async () => {
    renderNewQuoteBuilder();
    fetchMock.mockClear();
    fireEvent.change(quoteNameInput(), { target: { value: "Campus WiFi bid" } });
    await vi.advanceTimersByTimeAsync(QUOTE_AUTOSAVE_DEBOUNCE_MS + 100);
    await waitFor(() => {
      expect(quoteCreatePosts().length).toBeGreaterThanOrEqual(1);
    });
  });

  it("unload keepalive uses the latest payload after two quick edits", () => {
    renderBuilder();
    const quoteName = quoteNameInput();
    fireEvent.change(quoteName, { target: { value: "First" } });
    fireEvent.change(quoteName, { target: { value: "Second name" } });

    fetchMock.mockClear();
    window.dispatchEvent(new Event("pagehide"));

    const patchCall = fetchMock.mock.calls.find(([, init]) => {
      const initObj = init as RequestInit | undefined;
      return initObj?.method === "PATCH" && initObj.keepalive === true;
    });
    expect(patchCall).toBeTruthy();
    const body = JSON.parse(String(patchCall?.[1]?.body));
    expect(body.quoteName).toBe("Second name");
  });

});