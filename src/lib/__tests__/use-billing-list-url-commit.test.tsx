/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { useBillingListUrlCommit } from "@/lib/use-billing-list-url-commit";
import {
  buildBillingListCommittedSearch,
  parseBillingListUrlState,
} from "@/lib/billing-list-url";
import { INVOICE_LIST_STATUS_FILTERS } from "@/lib/billing-list-filter";
import { useListSearchParamsSync } from "@/lib/use-list-search-params-sync";
import {
  BILLING_LIST_QUERY_DEBOUNCE_MS,
  useBillingListDebouncedQuery,
} from "@/lib/use-billing-list-debounced-query";

function Harness({
  initialStatus = "ALL" as string,
  searchParams = new URLSearchParams(),
  replace,
}: {
  initialStatus?: string;
  searchParams?: URLSearchParams;
  replace: ReturnType<typeof vi.fn>;
}) {
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [query, setQuery] = useState("");
  const noteListUrlWrite = vi.fn();
  const router = { replace, push: vi.fn() };

  useBillingListUrlCommit({
    pathname: "/invoices",
    searchParams,
    query,
    statusFilter,
    noteListUrlWrite,
    router,
  });

  return (
    <button type="button" onClick={() => setStatusFilter("ISSUED")}>
      Issued
    </button>
  );
}

describe("useBillingListUrlCommit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("commits ?q= when search text diverges from the URL", async () => {
    const replace = vi.fn();
    function QHarness() {
      const [query, setQuery] = useState("");
      const noteListUrlWrite = vi.fn();
      useBillingListUrlCommit({
        pathname: "/proformas",
        searchParams: new URLSearchParams(),
        query,
        statusFilter: "ALL",
        noteListUrlWrite,
        router: { replace, push: vi.fn() },
      });
      return (
        <button type="button" onClick={() => setQuery("acme")}>
          Search
        </button>
      );
    }
    const { getByRole } = render(<QHarness />);
    fireEvent.click(getByRole("button", { name: "Search" }));
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/proformas?q=acme", { scroll: false });
    });
  });

  it("commits ?status= when filter state diverges from the URL", async () => {
    const replace = vi.fn();
    const { getByRole } = render(
      <Harness searchParams={new URLSearchParams()} replace={replace} />
    );
    fireEvent.click(getByRole("button", { name: "Issued" }));
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/invoices?status=ISSUED", {
        scroll: false,
      });
    });
  });

  it("does not replace when the URL already matches committed filters", async () => {
    const replace = vi.fn();
    render(
      <Harness
        initialStatus="ISSUED"
        searchParams={new URLSearchParams("status=ISSUED")}
        replace={replace}
      />
    );
    await waitFor(() => {
      expect(replace).not.toHaveBeenCalled();
    });
  });

  it("strips status from the URL when filter returns to ALL", async () => {
    const replace = vi.fn();
    function ClearHarness() {
      const [statusFilter, setStatusFilter] = useState("ISSUED");
      const noteListUrlWrite = vi.fn();
      useBillingListUrlCommit({
        pathname: "/invoices",
        searchParams: new URLSearchParams("status=ISSUED"),
        query: "",
        statusFilter,
        noteListUrlWrite,
        router: { replace, push: vi.fn() },
      });
      return (
        <button type="button" onClick={() => setStatusFilter("ALL")}>
          All
        </button>
      );
    }
    const { getByRole } = render(<ClearHarness />);
    fireEvent.click(getByRole("button", { name: "All" }));
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/invoices", { scroll: false });
    });
  });

  it("does not re-apply ?status= when top-nav clears the URL before state catches up", async () => {
    const replace = vi.fn();

    function TopNavHarness({
      searchParams,
    }: {
      searchParams: URLSearchParams;
    }) {
      const [query, setQuery] = useState(
        () => parseBillingListUrlState(searchParams, INVOICE_LIST_STATUS_FILTERS).q
      );
      const [statusFilter, setStatusFilter] = useState(
        () =>
          parseBillingListUrlState(searchParams, INVOICE_LIST_STATUS_FILTERS).status
      );
      const queryRef = useRef(query);
      const statusFilterRef = useRef(statusFilter);
      queryRef.current = query;
      statusFilterRef.current = statusFilter;
      const listUrlEchoGuardRef = useRef<(() => import("@/lib/list-search-params-sync").ListSearchParamsEcho) | null>(
        null
      );

      const noteListUrlWrite = useListSearchParamsSync({
        searchParams,
        parseFromUrl: useCallback(
          (params) =>
            parseBillingListUrlState(params, INVOICE_LIST_STATUS_FILTERS),
          []
        ),
        applyFromUrl: useCallback((parsed) => {
          setQuery(parsed.q);
          setStatusFilter(parsed.status);
        }, []),
        buildCommittedSearch: useCallback(
          () =>
            buildBillingListCommittedSearch({
              q: queryRef.current,
              status: statusFilterRef.current,
            }),
          []
        ),
        isQueryDebounceActive: useCallback(() => false, []),
        listUrlEchoGuardRef,
      });

      useBillingListUrlCommit({
        pathname: "/invoices",
        searchParams,
        query,
        statusFilter,
        noteListUrlWrite,
        router: { replace, push: vi.fn() },
        listUrlEchoGuard: useCallback(
          () => listUrlEchoGuardRef.current?.() ?? "idle",
          []
        ),
      });

      return (
        <span>
          {statusFilter}:{query}
        </span>
      );
    }

    const { rerender } = render(
      <TopNavHarness searchParams={new URLSearchParams("status=DRAFT")} />
    );

    replace.mockClear();

    rerender(
      <TopNavHarness searchParams={new URLSearchParams()} />
    );

    await waitFor(() => {
      expect(replace).not.toHaveBeenCalled();
    });
  });

  it("syncs ?q= on each debounced search without lag behind the echo guard", async () => {
    const replace = vi.fn();

    function IntegratedHarness({
      searchParams,
    }: {
      searchParams: URLSearchParams;
    }) {
      const {
        query,
        debouncedQuery,
        setQuery,
        applyQueryFromUrl,
        isQueryDebounceActive,
      } = useBillingListDebouncedQuery(
        parseBillingListUrlState(searchParams, INVOICE_LIST_STATUS_FILTERS).q
      );
      const [statusFilter, setStatusFilter] = useState(
        () =>
          parseBillingListUrlState(searchParams, INVOICE_LIST_STATUS_FILTERS)
            .status
      );
      const debouncedQueryRef = useRef(debouncedQuery);
      const statusFilterRef = useRef(statusFilter);
      debouncedQueryRef.current = debouncedQuery;
      statusFilterRef.current = statusFilter;
      const listUrlEchoGuardRef = useRef<
        (() => import("@/lib/list-search-params-sync").ListSearchParamsEcho) | null
      >(null);

      const noteListUrlWrite = useListSearchParamsSync({
        searchParams,
        parseFromUrl: useCallback(
          (params) =>
            parseBillingListUrlState(params, INVOICE_LIST_STATUS_FILTERS),
          []
        ),
        applyFromUrl: useCallback(
          (parsed) => {
            applyQueryFromUrl(parsed.q);
            setStatusFilter(parsed.status);
          },
          [applyQueryFromUrl]
        ),
        buildCommittedSearch: useCallback(
          () =>
            buildBillingListCommittedSearch({
              q: debouncedQueryRef.current,
              status: statusFilterRef.current,
            }),
          []
        ),
        isQueryDebounceActive,
        listUrlEchoGuardRef,
      });

      const replaceListUrl = useBillingListUrlCommit({
        pathname: "/invoices",
        searchParams,
        query: debouncedQuery,
        statusFilter,
        noteListUrlWrite,
        router: { replace, push: vi.fn() },
        listUrlEchoGuard: useCallback(
          () => listUrlEchoGuardRef.current?.() ?? "idle",
          []
        ),
      });

      return (
        <div>
          <input
            aria-label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ISSUED");
              replaceListUrl({ status: "ISSUED" });
            }}
          >
            Issued
          </button>
        </div>
      );
    }

    cleanup();
    vi.useFakeTimers();
    const { getByLabelText, getAllByRole, rerender } = render(
      <IntegratedHarness searchParams={new URLSearchParams()} />
    );

    const typeAndSync = async (value: string, expectedHref: string) => {
      replace.mockClear();
      fireEvent.change(getByLabelText("Search"), { target: { value } });
      await act(async () => {
        vi.advanceTimersByTime(BILLING_LIST_QUERY_DEBOUNCE_MS);
      });
      await act(async () => Promise.resolve());
      expect(replace).toHaveBeenLastCalledWith(expectedHref, {
        scroll: false,
      });
      const qs = expectedHref.includes("?")
        ? expectedHref.slice(expectedHref.indexOf("?") + 1)
        : "";
      rerender(
        <IntegratedHarness searchParams={new URLSearchParams(qs)} />
      );
      await act(async () => Promise.resolve());
    };

    await typeAndSync("INV0001", "/invoices?q=INV0001");
    await typeAndSync("zzzz", "/invoices?q=zzzz");
    await typeAndSync("INV0003", "/invoices?q=INV0003");

    replace.mockClear();
    fireEvent.click(
      getAllByRole("button", { name: "Issued" }).slice(-1)[0]!
    );
    await act(async () => Promise.resolve());
    expect(replace).toHaveBeenLastCalledWith(
      "/invoices?q=INV0003&status=ISSUED",
      { scroll: false }
    );

    vi.useRealTimers();
  });
});