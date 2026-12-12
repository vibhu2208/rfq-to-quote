/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { BillingListFilterBar } from "@/components/billing-list-filter-bar";

const baseProps = {
  searchPlaceholder: "Search number, client, quote, or proforma…",
  query: "nomatch",
  onQueryChange: vi.fn(),
  statusFilter: "ALL",
  onStatusFilterChange: vi.fn(),
  statusFilterKeys: ["DRAFT", "ISSUED"] as const,
  statusCounts: { ALL: 2, DRAFT: 1, ISSUED: 1 },
  onClearFilters: vi.fn(),
};

describe("BillingListFilterBar clear filters", () => {
  afterEach(() => {
    cleanup();
  });

  it("hides toolbar Clear filters when clearFiltersVisible is false", () => {
    render(<BillingListFilterBar {...baseProps} clearFiltersVisible={false} />);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("shows toolbar Clear filters when clearFiltersVisible is true", () => {
    render(<BillingListFilterBar {...baseProps} clearFiltersVisible={true} />);
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeTruthy();
  });
});