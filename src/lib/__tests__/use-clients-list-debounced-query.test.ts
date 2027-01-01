/** @vitest-environment happy-dom */
import { describe, expect, it, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  CLIENTS_LIST_QUERY_DEBOUNCE_MS,
  useClientsListDebouncedQuery,
} from "@/lib/use-clients-list-debounced-query";

describe("useClientsListDebouncedQuery", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it(`debounces at ${CLIENTS_LIST_QUERY_DEBOUNCE_MS}ms`, () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useClientsListDebouncedQuery(""));

    act(() => {
      result.current.setQ("Q");
    });
    expect(result.current.debouncedQ).toBe("");

    act(() => {
      vi.advanceTimersByTime(CLIENTS_LIST_QUERY_DEBOUNCE_MS - 1);
    });
    expect(result.current.debouncedQ).toBe("");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.debouncedQ).toBe("Q");
  });
});