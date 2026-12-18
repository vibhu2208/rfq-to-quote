/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QuotesListTable, type QuotesListRow } from "@/components/quotes-list-table";
import { parseQuoteListFilters } from "@/lib/quote-list";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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

function colWidthRem(col: Element): number {
  const match = col.className.match(/w-\[(\d+(?:\.\d+)?)rem\]/);
  if (!match) throw new Error(`Expected rem width class on col, got: ${col.className}`);
  return parseFloat(match[1]!);
}

function sampleQuoteRow(): QuotesListRow {
  return {
    id: "quote-1",
    quoteNumber: "QT-2026-001",
    quoteName: "Large deal",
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
    createdAt: "2026-12-01T00:00:00.000Z",
    attachmentCount: 0,
    lines: [],
  };
}

describe("QuotesListTable Updated and Total columns", () => {
  it("uses wide col widths and prevents Total cell from wrapping", () => {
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

    const cols = container.querySelectorAll("table colgroup col");
    expect(cols.length).toBe(7);
    expect(colWidthRem(cols[4]!)).toBeGreaterThanOrEqual(10);
    expect(colWidthRem(cols[5]!)).toBeGreaterThanOrEqual(9.5);

    expect(screen.getByText("14 Dec 2026, 09:49").closest("td")?.className).toMatch(
      /overflow-hidden/
    );

    const row = container.querySelector("tbody tr")!;
    const cells = row.querySelectorAll("td");
    expect(cells[5]?.className).toMatch(/whitespace-nowrap/);
    expect(cells[5]?.textContent).toMatch(/1,68,84,478\.40/);
  });
});