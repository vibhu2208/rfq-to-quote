/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QuotePreviewModal } from "@/components/quote-preview";
import { calculateQuoteTotals } from "@/lib/tax";

const calc = calculateQuoteTotals({
  lines: [{ qty: 1, unitPrice: 100, taxRate: 0, discountPercent: 0 }],
  withGst: false,
  buyerState: "Uttar Pradesh",
  sellerState: "Uttar Pradesh",
  gstMode: "AUTO",
  deliveryCharge: 0,
  discountPercent: 0,
  discountAmount: 0,
  otherTaxAmount: 0,
  overrides: {},
});

describe("QuotePreviewModal footer", () => {
  it("dedupes duplicated PH segments in the contact footer line", () => {
    render(
      <QuotePreviewModal
        open
        onClose={() => {}}
        quoteNumber="Q-TEST"
        company={{
          name: "Transoft",
          address: "Agra | PH: 0562-4004458 | PH: 0562-4004458",
          gstin: "",
          email: "",
          phone: "PH: 0562-4004458",
          mobile: "+91 9837066344",
        }}
        buyer={{
          name: "Buyer",
          company: "Co",
          email: "",
          phone: "",
          state: "Uttar Pradesh",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[
          {
            key: "l1",
            description: "Item",
            qty: 1,
            unit: "NOS",
            unitPrice: 100,
            taxRate: 0,
          },
        ]}
        calc={calc}
      />
    );

    const footer = screen.getByTestId("quote-preview-contact-line1");
    expect(footer.textContent).toBe(
      "Address: Agra | PH: 0562-4004458 | Mobile: +91 9837066344"
    );
  });

  const duplicatePhones =
    "PH: 0562-4004458 | PH: 0562-4004458 | Mobile: +91 9837066344";
  const expectedPhones = "PH: 0562-4004458 | Mobile: +91 9837066344";
  const baseProps = {
    open: true as const,
    onClose: () => {},
    quoteNumber: "Q-TEST",
    buyer: {
      name: "Buyer",
      company: "Co",
      email: "",
      phone: "",
      state: "Uttar Pradesh",
      address: "",
      gstin: "",
    },
    withGst: false as const,
    otherTaxLabel: "",
    lineItems: [
      {
        key: "l1",
        description: "Item",
        qty: 1,
        unit: "NOS",
        unitPrice: 100,
        taxRate: 0,
      },
    ],
    calc,
  };

  it("renders preview modal contact line once when phone env carries duplicated PH segments", () => {
    cleanup();
    render(
      <QuotePreviewModal
        {...baseProps}
        company={{
          name: "Transoft",
          address: "Agra",
          gstin: "",
          email: "",
          phone: duplicatePhones,
          mobile: "+91 9837066344",
        }}
      />
    );
    const footer = screen.getByTestId("quote-preview-contact-line1");
    expect(footer.textContent).toBe(
      "Address: Agra | PH: 0562-4004458 | Mobile: +91 9837066344"
    );
    expect((footer.textContent ?? "").match(/PH: 0562-4004458/g)?.length).toBe(1);
  });

  it("dedupes PH embedded in address tail with duplicate pipe segments", () => {
    cleanup();
    const addressTail =
      "31/472-C , Sultan Ganj Crossing , Bye Pass Road, Agra, Uttar Pradesh, 282004 PH: 0562-4004458";
    render(
      <QuotePreviewModal
        {...baseProps}
        company={{
          name: "Transoft",
          address: addressTail,
          gstin: "",
          email: "",
          phone: "PH: 0562-4004458",
          mobile: "+91 9837066344",
        }}
      />
    );
    expect(screen.getByTestId("quote-preview-contact-line1").textContent).toBe(
      "Address: 31/472-C , Sultan Ganj Crossing , Bye Pass Road, Agra, Uttar Pradesh, 282004 | PH: 0562-4004458 | Mobile: +91 9837066344"
    );
  });

  it.each([
    { label: "address", company: { address: duplicatePhones, phone: "", mobile: "", name: "T", gstin: "", email: "" } },
    { label: "phone", company: { address: "", phone: duplicatePhones, mobile: "", name: "T", gstin: "", email: "" } },
    { label: "mobile", company: { address: "", phone: "", mobile: duplicatePhones, name: "T", gstin: "", email: "" } },
  ])("dedupes duplicated PH when stored on $label", ({ company }) => {
    cleanup();
    render(
      <QuotePreviewModal
        {...baseProps}
        company={company}
      />
    );
    expect(screen.getByTestId("quote-preview-contact-line1").textContent).toBe(
      expectedPhones
    );
  });
});

describe("QuotePreviewModal seller header", () => {
  it("shows GSTIN without the seller address line", () => {
    cleanup();
    render(
      <QuotePreviewModal
        open
        onClose={() => {}}
        quoteNumber="Q-TEST"
        company={{
          name: "Transoft Infotech",
          address: "31/472-C, Sultan Ganj Crossing, Agra",
          gstin: "09AANPA0445N1ZK",
          email: "",
          phone: "",
        }}
        buyer={{
          name: "Buyer",
          company: "Co",
          email: "",
          phone: "",
          state: "Uttar Pradesh",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[]}
        calc={calc}
      />
    );

    const header = screen.getByTestId("quote-seller-header");
    expect(header.textContent).toContain("Transoft Infotech");
    expect(header.textContent).toContain("GSTIN: 09AANPA0445N1ZK");
    expect(header.textContent).not.toContain("Seller GSTIN");
    expect(header.textContent).not.toContain("Sultan Ganj");
  });
});

describe("QuotePreviewModal commercial terms", () => {
  it("hides payment, validity, and delivery when they are empty", () => {
    cleanup();
    render(
      <QuotePreviewModal
        open
        onClose={() => {}}
        quoteNumber="Q-TEST"
        termsText={"Validity: Not specified\nDelivery: Not specified"}
        company={{
          name: "Transoft",
          address: "",
          gstin: "",
          email: "",
          phone: "",
          paymentTerms: "Against Delivery",
        }}
        buyer={{
          name: "Buyer",
          company: "Co",
          email: "",
          phone: "",
          state: "Uttar Pradesh",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[
          {
            key: "l1",
            description: "Item",
            qty: 1,
            unit: "NOS",
            unitPrice: 100,
            taxRate: 0,
          },
        ]}
        calc={calc}
      />
    );

    expect(screen.queryByText(/Payment Terms:/i)).toBeNull();
    expect(screen.queryByText(/Validity:/i)).toBeNull();
    expect(screen.queryByText(/Delivery:/i)).toBeNull();
    expect(screen.queryByText(/Not specified/i)).toBeNull();
  });
});

describe("QuotePreviewModal dismiss and a11y", () => {
  const minimalCompany = {
    name: "T",
    address: "",
    gstin: "",
    email: "",
    phone: "",
  };

  it("exposes dialog semantics and closes on Escape", () => {
    cleanup();
    let closed = false;
    render(
      <QuotePreviewModal
        open
        onClose={() => {
          closed = true;
        }}
        quoteNumber="Q-2026-0228"
        company={minimalCompany}
        buyer={{
          name: "",
          company: "Co",
          email: "",
          phone: "",
          state: "",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[]}
        calc={calc}
      />
    );
    const dialog = screen.getByRole("dialog", { name: /quote preview/i });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closed).toBe(true);
  });

  it("does not close on Escape when dismiss is disabled", () => {
    cleanup();
    let closed = false;
    render(
      <QuotePreviewModal
        open
        dismissDisabled
        onClose={() => {
          closed = true;
        }}
        quoteNumber="Q-TEST"
        company={minimalCompany}
        buyer={{
          name: "",
          company: "",
          email: "",
          phone: "",
          state: "",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[]}
        calc={calc}
      />
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closed).toBe(false);
  });
});