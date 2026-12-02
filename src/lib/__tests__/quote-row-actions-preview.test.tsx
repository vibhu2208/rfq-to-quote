/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
  it("opens preview without buyer readiness gate", async () => {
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
    expect(screen.getByTestId("quote-preview-modal")).toBeTruthy();
  });
});