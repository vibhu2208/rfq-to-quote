/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { useBillingListUrlCommit } from "@/lib/use-billing-list-url-commit";
import {
  buildBillingListCommittedSearch,
  parseBillingListUrlState,
} from "@/lib/billing-list-url";
import { INVOICE_LIST_STATUS_FILTERS } from "@/lib/billing-list-filter";
import { useListSearchParamsSync } from "@/lib/use-list-search-params-sync";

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
});