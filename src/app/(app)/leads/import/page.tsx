import { LeadImportForm } from "@/components/leads/lead-import-form";

export const dynamic = "force-dynamic";

export default function LeadImportPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-dark-primary">
            Import / Export
          </h1>
          <p className="text-sm text-mid-green">
            CSV import with duplicate detection, or export the current lead set
          </p>
        </div>
        {/* API route returns a file download; not a client-side page navigation. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/leads/export"
          className="rounded-full bg-dark-secondary/8 px-3 py-1.5 text-sm"
        >
          Export CSV
        </a>
      </div>

      <LeadImportForm />
    </div>
  );
}