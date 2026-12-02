"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Money, StatusBadge } from "@/components/ui";
import { format } from "date-fns";

export type ProformaListRow = {
  id: string;
  number: string;
  partyName: string;
  status: string;
  quoteNumber: string | null;
  issueDate: Date;
  total: number;
  rowStripe: boolean;
};

export function ProformasListTable({ rows }: { rows: ProformaListRow[] }) {
  const router = useRouter();

  return (
    <div className="overflow-hidden rounded-xl bg-white/40 shadow-[0_4px_20px_rgba(11,43,38,0.06)]">
      <table className="w-full text-left text-sm">
        <thead className="bg-dark-secondary/5 text-mid-green">
          <tr>
            <th className="px-4 py-3 font-medium">Number</th>
            <th className="px-4 py-3 font-medium">Party</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Quote</th>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-mid-green">
                No proformas yet.
              </td>
            </tr>
          ) : (
            rows.map((p) => {
              const href = `/proformas/${p.id}`;
              return (
                <tr
                  key={p.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`Open proforma ${p.number}`}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("a,button,input,select,textarea,label")) return;
                    router.push(href);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    const target = e.target as HTMLElement;
                    if (target.closest("a,button,input,select,textarea,label")) return;
                    router.push(href);
                  }}
                  className={`cursor-pointer hover:bg-mid-green/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mid-green/60 ${
                    p.rowStripe ? "bg-light-green/10" : undefined
                  }`}
                >
                  <td className="px-4 py-3">
                    <Link
                      href={href}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium hover:text-mid-green"
                    >
                      {p.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{p.partyName}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-mid-green">{p.quoteNumber || "—"}</td>
                  <td className="px-4 py-3 text-mid-green">{format(p.issueDate, "dd MMM yyyy")}</td>
                  <td className="px-4 py-3 text-right">
                    <Money value={p.total} />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}