/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QuotesListTable, type QuotesListRow } from "@/components/quotes-list-table";
import { parseQuoteListFilters } from "@/lib/quote-list";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/quote-row-actions", () => ({
  QuoteRowActions: () => null,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function sampleQuoteRow(): QuotesListRow {
  return {
    id: "quote-1",
    quoteNumber: "QT-2026-001",
    quoteName: "Large deal",
    remarks: "",
    status: "DRAFT",
    buyerCompany: "Buyer Corp",
    buyerName: "Buyer",
    buyerEmail: "",
    buyerPhone: "",
    buyerAddress: "",
    buyerState: "",
    needsAssistance: false,
    lastReplyIntent: null,
    sentAt: null,
    issuedAt: null,
    updatedAt: "2026-12-14T04:19:00.000Z",
    grandTotal: 100,
    createdAt: "2026-12-01T06:30:00.000Z",
    source: "WHATSAPP",
    lead: null,
    attachmentCount: 0,
    lines: [],
  };
}

function renderTable(filters = parseQuoteListFilters({})) {
  return render(
    <QuotesListTable
      quotes={[sampleQuoteRow()]}
      filters={filters}
      total={1}
      filteredTotal={100}
      fromRow={1}
      toRow={1}
      pageCount={1}
    />
  );
}

describe("QuotesListTable column filters", () => {
  afterEach(() => {
    cleanup();
    replace.mockClear();
  });

  it("keeps quote and total sorting, and removes buyer and status sorting", () => {
    renderTable();

    expect(screen.getByRole("button", { name: /Quote/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Total/ })).toBeTruthy();
    expect(screen.getByTitle("Sort by updated")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buyer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Status/ })).toBeNull();
    expect(screen.getByText("Buyer")).toBeTruthy();
  });

  it("uses the same header casing on every column", () => {
    const { container } = renderTable();
    const headers = [...container.querySelectorAll("thead th")].slice(1);
    for (const header of headers) {
      expect(header.className).toMatch(/uppercase/);
      const control = header.querySelector("button, span");
      if (control) expect(control.className).toMatch(/uppercase/);
    }
  });

  it("filters status to Draft, Sent, Negotiation, or Assist", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Status" }));
    expect(screen.getByRole("button", { name: "Draft" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sent" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Negotiation" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Under negotiation" })).toBeNull();
    expect(screen.getByRole("button", { name: "Assist" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Sent" }));
    expect(replace).toHaveBeenCalledWith("/quotes?status=SENT", { scroll: false });
  });

  it("filters assist quotes from the status menu", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Status" }));
    fireEvent.click(screen.getByRole("button", { name: "Assist" }));
    expect(replace).toHaveBeenCalledWith("/quotes?assist=1", { scroll: false });
  });

  it("opens a created calendar with date and time controls", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Created" }));
    expect(screen.getByLabelText("Created date")).toBeTruthy();
    expect(screen.getByLabelText("Created time")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Created date"), {
      target: { value: "2026-12-24" },
    });
    fireEvent.change(screen.getByLabelText("Created time"), {
      target: { value: "03:53" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply Created filter" }));

    expect(replace).toHaveBeenCalledWith("/quotes?created=2026-12-24T03%3A53", {
      scroll: false,
    });
  });

  it("opens an updated calendar with date and time controls", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Updated" }));
    fireEvent.change(screen.getByLabelText("Updated date"), {
      target: { value: "2026-12-24" },
    });
    fireEvent.change(screen.getByLabelText("Updated time"), {
      target: { value: "04:10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply Updated filter" }));

    expect(replace).toHaveBeenCalledWith("/quotes?updatedAt=2026-12-24T04%3A10", {
      scroll: false,
    });
  });

  it("fits the quotes table without forcing horizontal scroll", () => {
    const { container } = renderTable();
    const table = container.querySelector("table");
    expect(table?.className).not.toMatch(/min-w-\[/);
    expect(table?.parentElement?.className).toMatch(/overflow-x-hidden/);
    const headers = [...container.querySelectorAll("thead th")];
    for (const header of headers) {
      expect(header.className).toMatch(/overflow-hidden/);
    }
  });

  it("shows Negotiation on under-negotiation quote rows", () => {
    render(
      <QuotesListTable
        quotes={[{ ...sampleQuoteRow(), status: "UNDER_NEGOTIATION" }]}
        filters={parseQuoteListFilters({})}
        total={1}
        filteredTotal={100}
        fromRow={1}
        toRow={1}
        pageCount={1}
      />
    );
    expect(screen.getByText("Negotiation")).toBeTruthy();
    expect(screen.queryByText("Under negotiation")).toBeNull();
  });

  it("does not update another datetime filter while opening one", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Created" }));
    fireEvent.click(screen.getByRole("button", { name: "Filter Updated" }));

    expect(
      error.mock.calls.some((args) =>
        String(args[0]).includes("Cannot update a component")
      )
    ).toBe(false);
    error.mockRestore();
  });

  it("closes the status menu when the created calendar opens", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Status" }));
    expect(screen.getByRole("button", { name: "All statuses" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Filter Created" }));
    expect(screen.queryByRole("button", { name: "All statuses" })).toBeNull();
    expect(screen.getByLabelText("Created date")).toBeTruthy();
  });

  it("lets created time be picked with hour and minute controls", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Created" }));
    fireEvent.change(screen.getByLabelText("Created date"), {
      target: { value: "2026-12-24" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Created hour" }));
    fireEvent.click(
      within(screen.getByRole("listbox", { name: "Created hour" })).getByRole(
        "option",
        { name: "03" }
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Created minute" }));
    fireEvent.click(
      within(screen.getByRole("listbox", { name: "Created minute" })).getByRole(
        "option",
        { name: "53" }
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply Created filter" }));

    expect(replace).toHaveBeenCalledWith("/quotes?created=2026-12-24T03%3A53", {
      scroll: false,
    });
  });

  it("keeps created and updated time on one line without vertical scroll", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Created" }));
    const createdTime = screen.getByRole("group", { name: "Created time picker" });
    const createdTimeRow = createdTime.querySelector("[data-quote-time-row]");
    expect(createdTime.className).not.toMatch(/overflow-y-auto/);
    expect(createdTimeRow?.className).toMatch(/flex/);
    expect(createdTimeRow?.className).toMatch(/items-center/);
    expect(createdTimeRow?.className).not.toMatch(/flex-col/);
    expect(screen.getByRole("button", { name: "Created hour" }).textContent).toBe(
      "00"
    );
    expect(
      screen.getByRole("button", { name: "Created minute" }).textContent
    ).toBe("00");
    expect(screen.queryByRole("listbox", { name: "Created hour" })).toBeNull();
    expect(screen.queryByRole("listbox", { name: "Created minute" })).toBeNull();
    expect(screen.queryByText("Hour")).toBeNull();
    expect(screen.queryByText("Minute")).toBeNull();

    const createdPanel = document.querySelector("[data-quote-column-filter]");
    expect(createdPanel?.className).not.toMatch(/overflow-y-auto/);

    fireEvent.click(screen.getByRole("button", { name: "Created hour" }));
    const createdHour = screen.getByRole("listbox", { name: "Created hour" });
    expect(createdHour.className).toMatch(/grid/);
    expect(createdHour.className).not.toMatch(/overflow-y-auto/);
    expect(within(createdHour).getByRole("option", { name: "00" })).toBeTruthy();
    expect(within(createdHour).getByRole("option", { name: "23" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Created minute" }));
    const createdMinute = screen.getByRole("listbox", { name: "Created minute" });
    expect(createdMinute.className).toMatch(/grid/);
    expect(createdMinute.className).not.toMatch(/overflow-y-auto/);
    expect(within(createdMinute).getByRole("option", { name: "00" })).toBeTruthy();
    expect(within(createdMinute).getByRole("option", { name: "59" })).toBeTruthy();
    expect(
      screen.getByLabelText("Created date").className
    ).toMatch(/sr-only/);

    fireEvent.click(screen.getByRole("button", { name: "Filter Updated" }));
    const updatedTime = screen.getByRole("group", { name: "Updated time picker" });
    const updatedTimeRow = updatedTime.querySelector("[data-quote-time-row]");
    expect(updatedTime.className).not.toMatch(/overflow-y-auto/);
    expect(updatedTimeRow?.className).toMatch(/flex/);
    expect(updatedTimeRow?.className).toMatch(/items-center/);
    expect(screen.getByRole("button", { name: "Updated hour" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Updated minute" })).toBeTruthy();
    const updatedPanel = document.querySelector("[data-quote-column-filter]");
    expect(updatedPanel?.className).not.toMatch(/overflow-y-auto/);
  });

  it("lets updated time be picked with hour and minute lists", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Updated" }));
    fireEvent.change(screen.getByLabelText("Updated date"), {
      target: { value: "2026-12-24" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Updated hour" }));
    fireEvent.click(
      within(screen.getByRole("listbox", { name: "Updated hour" })).getByRole(
        "option",
        { name: "04" }
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Updated minute" }));
    fireEvent.click(
      within(screen.getByRole("listbox", { name: "Updated minute" })).getByRole(
        "option",
        { name: "10" }
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply Updated filter" }));

    expect(replace).toHaveBeenCalledWith("/quotes?updatedAt=2026-12-24T04%3A10", {
      scroll: false,
    });
  });

  it("lists quote sources like a multi-select spreadsheet filter", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Filter Source" }));
    expect(screen.getByLabelText("WhatsApp")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Manual Entry")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("WhatsApp"));
    fireEvent.click(screen.getByLabelText("Email"));
    fireEvent.click(screen.getByRole("button", { name: "Apply Source filter" }));

    expect(replace).toHaveBeenCalledWith("/quotes?source=WHATSAPP%2CEMAIL", {
      scroll: false,
    });
  });
});
