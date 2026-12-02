/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QuoteRowActions } from "@/components/quote-row-actions";

vi.mock("@/components/app-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/quote-pdf-preview-modal", () => ({
  QuotePdfPreviewModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="quote-preview-modal">Preview open</div> : null,
}));

vi.mock("@/components/quote-attachments-dialog", () => ({
  QuoteAttachmentsDialog: () => null,
}));

describe("QuoteRowActions preview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens preview without buyer readiness gate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ updatedAt: "2026-01-01T00:00:00.000Z" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );
    const user = userEvent.setup();
    render(
      <QuoteRowActions
        quote={{
          id: "q-1",
          quoteNumber: "QT-2026-0001",
          buyerEmail: "",
          buyerPhone: "",
          buyerCompany: "",
          buyerAddress: "",
          buyerState: "",
        }}
      />
    );

    await user.click(screen.getByTitle("Preview"));
    await waitFor(() => {
      expect(screen.getByTestId("quote-preview-modal")).toBeTruthy();
    });
  });
});