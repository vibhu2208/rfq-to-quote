import { SectionNotFound } from "@/components/section-not-found";

export default function ProformaNotFound() {
  return (
    <SectionNotFound
      title="Proforma not found"
      backHref="/proformas"
      backLabel="Back to Proformas"
    />
  );
}