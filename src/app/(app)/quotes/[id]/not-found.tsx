import { SectionNotFound } from "@/components/section-not-found";

export default function QuoteNotFound() {
  return (
    <SectionNotFound
      title="Quote not found"
      backHref="/quotes"
      backLabel="Back to Quotes"
    />
  );
}