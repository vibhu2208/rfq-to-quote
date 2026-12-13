/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { useBillingListUrlCommit } from "@/lib/use-billing-list-url-commit";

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
});