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
    grandTotal: 100,
    createdAt: "2026-12-01T06:30:00.000Z",
    source: "WHATSAPP",
    lead: null,
    attachmentCount: 0,
    lines: [],
  };
}

function renderPagedTable(page: number, pageCount: number) {
  return render(
    <QuotesListTable
      quotes={[sampleQuoteRow()]}
      filters={parseQuoteListFilters({ page: String(page) })}
      total={pageCount * 25}
      filteredTotal={100}
      fromRow={(page - 1) * 25 + 1}
      toRow={page * 25}
      pageCount={pageCount}
    />
  );
}

describe("QuotesListTable pagination", () => {
  it("shows Previous and Next controls with a page indicator", () => {
    renderPagedTable(1, 3);

    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("link", { name: "Next" });

    expect(previous.getAttribute("aria-disabled")).toBe("true");
    expect(next.getAttribute("href")).toBe("/quotes?page=2");
    expect(screen.getByText("1 / 3")).toBeTruthy();
    expect(previous.className).toMatch(/rounded-full/);
    expect(previous.className).toMatch(/text-mid-green/);
    expect(next.className).toMatch(/rounded-full/);
    expect(next.className).toMatch(/bg-dark-primary/);
  });

  it("enables Previous and disables Next on the last page", () => {
    renderPagedTable(3, 3);

    const previous = screen.getByRole("link", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });

    expect(previous.getAttribute("href")).toBe("/quotes?page=2");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(next.className).toMatch(/text-mid-green/);
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });
});
