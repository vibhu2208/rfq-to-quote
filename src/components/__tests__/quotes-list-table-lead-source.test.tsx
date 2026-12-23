/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

vi.mock("@/components/leads/lead-detail-drawer", () => ({
  LeadDetailDrawer: ({
    leadId,
    open,
  }: {
    leadId: string | null;
    open: boolean;
  }) => (open ? <div role="dialog">Lead drawer {leadId}</div> : null),
}));

function quoteRow(overrides: Partial<QuotesListRow> = {}): QuotesListRow {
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
    attachmentCount: 0,
    lines: [],
    lead: null,
    ...overrides,
  };
}

function renderTable(quotes: QuotesListRow[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <QuotesListTable
        quotes={quotes}
        filters={parseQuoteListFilters({})}
        total={quotes.length}
        filteredTotal={100}
        fromRow={1}
        toRow={quotes.length}
        pageCount={1}
      />
    </QueryClientProvider>
  );
}

describe("QuotesListTable lead source", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ items: [] }),
      }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows lead info for a quote that came from a lead and opens the lead drawer", () => {
    renderTable([
      quoteRow({
        lead: {
          id: "lead-9",
          leadNumber: "L-2026-00008",
          customerCompany: "Acme Traders",
          customerName: "Ravi",
          subject: "Pump RFQ",
        },
      }),
    ]);

    expect(screen.getByText("WhatsApp")).toBeTruthy();
    expect(screen.getByText("L-2026-00008 · Acme Traders")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Open lead L-2026-00008" })
    );

    expect(screen.getByRole("dialog").textContent).toContain("Lead drawer lead-9");
  });

  it("keeps a plain source label when the quote did not come from a lead", () => {
    renderTable([
      quoteRow({
        source: "MANUAL_ENTRY",
        lead: null,
      }),
    ]);

    expect(screen.getByText("Manual Entry")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Open lead/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
