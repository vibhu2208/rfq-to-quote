/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProformasListTable } from "@/components/proformas-list-table";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("ProformasListTable", () => {
  it("opens the proforma when the row is activated with keyboard", () => {
    push.mockClear();
    render(
      <ProformasListTable
        rows={[
          {
            id: "pf-1",
            number: "PI0004",
            partyName: "Acme Corp",
            status: "ISSUED",
            quoteNumber: "Q-2026-0034",
            issueDate: new Date("2026-09-22"),
            total: 1200,
            rowStripe: false,
          },
        ]}
      />
    );

    const row = screen.getByRole("link", { name: /open proforma pi0004/i });
    fireEvent.keyDown(row, { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/proformas/pf-1");
  });

  it("does not navigate when a nested link is clicked", () => {
    push.mockClear();
    render(
      <ProformasListTable
        rows={[
          {
            id: "pf-2",
            number: "PI0005",
            partyName: "Beta",
            status: "DRAFT",
            quoteNumber: null,
            issueDate: new Date("2026-09-22"),
            total: 500,
            rowStripe: true,
          },
        ]}
      />
    );

    fireEvent.click(screen.getByRole("link", { name: "PI0005" }));
    expect(push).not.toHaveBeenCalled();
  });
});