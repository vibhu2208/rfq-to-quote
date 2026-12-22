/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import {
  BILLING_LIST_QUERY_DEBOUNCE_MS,
  useBillingListDebouncedQuery,
} from "@/lib/use-billing-list-debounced-query";

function DebounceHarness() {
  const { query, debouncedQuery, setQuery } = useBillingListDebouncedQuery("");
  return (
    <>
      <input
        aria-label="Search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <span data-testid="debounced">{debouncedQuery}</span>
    </>
  );
}

describe("useBillingListDebouncedQuery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("commits trimmed query after debounce", async () => {
    const { getByLabelText, getByTestId } = render(<DebounceHarness />);
    fireEvent.change(getByLabelText("Search"), { target: { value: "  acme  " } });
    expect(getByTestId("debounced").textContent).toBe("");
    await act(async () => {
      vi.advanceTimersByTime(BILLING_LIST_QUERY_DEBOUNCE_MS);
    });
    expect(getByTestId("debounced").textContent).toBe("acme");
  });

  it("tracks sequential debounced values without skipping a step", async () => {
    const { getByLabelText, getByTestId } = render(<DebounceHarness />);
    const input = getByLabelText("Search");

    fireEvent.change(input, { target: { value: "PI0001" } });
    await act(async () => {
      vi.advanceTimersByTime(BILLING_LIST_QUERY_DEBOUNCE_MS);
    });
    expect(getByTestId("debounced").textContent).toBe("PI0001");

    fireEvent.change(input, { target: { value: "zzzz" } });
    await act(async () => {
      vi.advanceTimersByTime(BILLING_LIST_QUERY_DEBOUNCE_MS);
    });
    expect(getByTestId("debounced").textContent).toBe("zzzz");

    fireEvent.change(input, { target: { value: "PI0004" } });
    await act(async () => {
      vi.advanceTimersByTime(BILLING_LIST_QUERY_DEBOUNCE_MS);
    });
    expect(getByTestId("debounced").textContent).toBe("PI0004");
  });
});