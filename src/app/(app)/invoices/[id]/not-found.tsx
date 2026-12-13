import { SectionNotFound } from "@/components/section-not-found";

export default function InvoiceNotFound() {
  return (
    <SectionNotFound
      title="Invoice not found"
      backHref="/invoices"
      backLabel="Back to Invoices"
    />
  );
}