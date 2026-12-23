/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QuotesListTable, type QuotesListRow } from "@/components/quotes-list-table";
import { parseQuoteListFilters } from "@/lib/quote-list";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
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
    grandTotal: 16884478.4,
    createdAt: "2026-12-01T06:30:00.000Z",
    source: "WHATSAPP",
    lead: null,
    attachmentCount: 0,
    lines: [],
  };
}

describe("QuotesListTable Created, Updated, Source, and Total columns", () => {
  it("shows created date and source, and keeps Total from wrapping", () => {
    const { container } = render(
      <QuotesListTable
        quotes={[sampleQuoteRow()]}
        filters={parseQuoteListFilters({})}
        total={1}
        filteredTotal={16884478.4}
        fromRow={1}
        toRow={1}
        pageCount={1}
      />
    );

    expect(screen.getByText("Created")).toBeTruthy();
    expect(screen.getByText("Source")).toBeTruthy();
    expect(screen.getByText("01 Dec 2026")).toBeTruthy();
    expect(screen.getByText("12:00")).toBeTruthy();
    expect(screen.getByText("WhatsApp")).toBeTruthy();

    const cols = container.querySelectorAll("table colgroup col");
    expect(cols.length).toBe(10);
    expect(cols[4]?.className).toBeTruthy();
    expect(cols[5]?.className).toBeTruthy();
    expect(cols[7]?.className).toBeTruthy();

    expect(screen.getByText("14 Dec 2026").closest("td")?.className).toMatch(
      /overflow-hidden/
    );

    const row = container.querySelector("tbody tr")!;
    const cells = row.querySelectorAll("td");
    expect(cells[7]?.className).toMatch(/whitespace-nowrap/);
    expect(cells[7]?.textContent).toMatch(/1,68,84,478\.40/);
  });
});