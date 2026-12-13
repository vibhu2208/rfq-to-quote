/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InvoicesListTable } from "@/components/invoices-list-table";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const sampleRows = [
  {
    id: "inv-1",
    number: "INV-1001",
    partyName: "Acme Corp",
    displayStatus: "ISSUED",
    quoteNumber: "Q-1",
    proformaNumber: null,
    issueDate: new Date("2026-01-01"),
    balanceDue: 500,
    total: 1000,
  },
  {
    id: "inv-2",
    number: "INV-1002",
    partyName: "Beta Ltd",
    displayStatus: "PAID",
    quoteNumber: null,
    proformaNumber: "PI-9",
    issueDate: new Date("2026-01-02"),
    balanceDue: 0,
    total: 2000,
  },
];

describe("InvoicesListTable status URL sync", () => {
  beforeEach(() => {
    replace.mockClear();
  });

  it("updates the router when a status tab is selected", async () => {
    render(<InvoicesListTable rows={sampleRows} />);

    fireEvent.click(
      screen.getAllByRole("tab", { name: /issued \(unpaid\)/i })[0]!
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalled();
    });
    const href = replace.mock.calls.at(-1)?.[0] as string;
    expect(href).toContain("status=ISSUED");
  });

});