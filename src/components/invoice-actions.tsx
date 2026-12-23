"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessageFromJson, readJsonResponse } from "@/lib/http";
import { ClientGstinGate } from "@/components/client-gstin-gate";
import { ISSUED_TAX_INVOICE_STATUSES } from "@/lib/accounting/proforma-detail";
import {
  invoiceIssueBlockTitle,
  invoiceIssueBlocked,
  invoiceIsDuplicateDraft,
} from "@/lib/invoice-issue-guard";
import { InvoiceCancelModal } from "@/components/invoice-cancel-modal";
import {
  invoiceCancelActionBlockTitle,
  invoiceCancelActionBlocked,
  invoiceEinvoiceActionBlockTitle,
  invoiceEinvoiceActionBlocked,
  showInvoiceClientGstinInActions,
} from "@/lib/invoice-detail-display";

const ISSUED_TAX_STATUS_SET = new Set<string>(ISSUED_TAX_INVOICE_STATUSES);

export function InvoiceActions({
  invoiceId,
  invoiceNumber,
  status,
  ledgerStatus,
  partyId,
  partyName,
  partyGstin,
  headerBuyerGstin,
  issuedSiblingInvoice,
  proformaNumber,
}: {
  invoiceId: string;
  invoiceNumber: string;
  status: string;
  /** Ledger-resolved status (may show PAID when proforma credit zeroed balance). */
  ledgerStatus: string;
  partyId: string;
  partyName: string;
  partyGstin: string | null;
  /** When set, suppress duplicate Client GSTIN under actions if it matches the header. */
  headerBuyerGstin?: string | null;
  issuedSiblingInvoice?: { id: string; number: string } | null;
  proformaNumber?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const hasGstin = Boolean((partyGstin || "").trim());
  const duplicateDraft = invoiceIsDuplicateDraft(status, issuedSiblingInvoice);
  const duplicateIssued =
    ISSUED_TAX_STATUS_SET.has(status) && Boolean(issuedSiblingInvoice?.id);
  const needsGstinGate =
    status === "DRAFT" && !hasGstin && !duplicateDraft;
  const showClientGstinLine = showInvoiceClientGstinInActions({
    headerBuyerGstin: headerBuyerGstin ?? null,
    needsGstinGate,
    partyGstin,
  });
  const blockIssue = invoiceIssueBlocked({
    status,
    hasGstin,
    duplicateDraft,
  });
  const issueDisabledTitle = invoiceIssueBlockTitle({
    duplicateDraft,
    hasGstin,
  });
  const cancelBlocked = invoiceCancelActionBlocked(ledgerStatus);
  const cancelBlockTitle = invoiceCancelActionBlockTitle(ledgerStatus);
  const einvoiceBlocked = invoiceEinvoiceActionBlocked(ledgerStatus);
  const einvoiceBlockTitle = invoiceEinvoiceActionBlockTitle(ledgerStatus);

  async function run(action: string, body?: Record<string, unknown>) {
    if (action === "issue" && duplicateDraft) {
      setError("This proforma already has an issued tax invoice.");
      return;
    }
    if (action === "issue" && !hasGstin) {
      setError("Add the client GSTIN before issuing the tax invoice.");
      return;
    }
    setBusy(action);
    setError("");
    try {
      if (action === "pdf") {
        const res = await fetch(`/api/invoices/${invoiceId}/pdf`);
        if (!res.ok) {
          const { data, parseError } = await readJsonResponse(res);
          throw new Error(errorMessageFromJson(data, parseError || "PDF generation failed"));
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const opened = window.open(url, "_blank");
        if (!opened) {
          const a = document.createElement("a");
          a.href = url;
          a.download = `invoice-${invoiceId}.pdf`;
          a.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return;
      }
      if (action === "einvoice") {
        const res = await fetch("/api/gst", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "einvoice", invoiceId, approved: true }),
        });
        const { data, parseError } = await readJsonResponse<{
          irn?: string;
          responsePayload?: { message?: string };
          error?: string;
        }>(res);
        if (!res.ok) {
          throw new Error(errorMessageFromJson(data, parseError || "E-invoice failed"));
        }
        alert(data?.irn ? `IRN: ${data.irn}` : data?.responsePayload?.message || "Submitted");
        router.refresh();
        return;
      }
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const { data, parseError } = await readJsonResponse(res);
      if (!res.ok) {
        throw new Error(errorMessageFromJson(data, parseError || "Action failed"));
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      {needsGstinGate ? (
        <ClientGstinGate
          partyId={partyId}
          partyName={partyName}
          onLinked={() => {
            setError("");
            router.refresh();
          }}
        />
      ) : showClientGstinLine ? (
        <p className="text-xs text-mid-green">
          Client GSTIN: <span className="font-mono">{partyGstin}</span>
        </p>
      ) : null}

      {duplicateDraft && issuedSiblingInvoice ? (
        <p className="rounded-lg border border-light-green/30 bg-white/50 p-3 text-sm text-mid-green">
          {proformaNumber ? (
            <>
              Proforma {proformaNumber} already has an issued tax invoice (
              <Link
                href={`/invoices/${issuedSiblingInvoice.id}`}
                className="font-medium text-dark-primary underline"
              >
                {issuedSiblingInvoice.number}
              </Link>
              ). Cancel this duplicate draft instead of issuing it.
            </>
          ) : (
            <>
              This proforma already has an issued tax invoice (
              <Link
                href={`/invoices/${issuedSiblingInvoice.id}`}
                className="font-medium text-dark-primary underline"
              >
                {issuedSiblingInvoice.number}
              </Link>
              ). Cancel this duplicate draft instead of issuing it.
            </>
          )}
        </p>
      ) : null}

      {duplicateIssued && !duplicateDraft && issuedSiblingInvoice ? (
        <p className="rounded-lg border border-amber-600/40 bg-amber-50/80 p-3 text-sm text-amber-950">
          <span className="font-medium">Duplicate invoice warning:</span>{" "}
          {proformaNumber ? (
            <>
              Proforma {proformaNumber} also has another issued tax invoice (
              <Link
                href={`/invoices/${issuedSiblingInvoice.id}`}
                className="font-medium underline"
              >
                {issuedSiblingInvoice.number}
              </Link>
              ). Verify before approving an e-invoice or recording payment.
            </>
          ) : (
            <>
              This proforma also has another issued tax invoice (
              <Link
                href={`/invoices/${issuedSiblingInvoice.id}`}
                className="font-medium underline"
              >
                {issuedSiblingInvoice.number}
              </Link>
              ). Verify before approving an e-invoice or recording payment.
            </>
          )}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {status === "DRAFT" ? (
          <button
            type="button"
            disabled={!!busy || blockIssue}
            title={issueDisabledTitle}
            onClick={() => run("issue", { action: "issue" })}
            className="rounded-lg bg-mid-green px-3 py-1.5 text-sm text-background hover:bg-dark-secondary disabled:opacity-50"
          >
            {busy === "issue" ? "Issuing…" : "Issue invoice"}
          </button>
        ) : null}
        {status !== "CANCELLED" && status !== "VOID" ? (
          <button
            type="button"
            disabled={!!busy || cancelBlocked}
            title={cancelBlockTitle}
            onClick={() => setCancelOpen(true)}
            className="rounded-lg border border-dark-primary/20 px-3 py-1.5 text-sm hover:bg-dark-primary/10 disabled:opacity-50"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          disabled={!!busy}
          onClick={() => run("pdf")}
          className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10"
        >
          PDF
        </button>
        {status !== "DRAFT" ? (
          <button
            type="button"
            disabled={!!busy || einvoiceBlocked}
            title={einvoiceBlockTitle}
            onClick={() => run("einvoice")}
            className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10 disabled:opacity-50"
          >
            Approve e-invoice
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-dark-primary">{error}</p> : null}

      {cancelOpen ? (
        <InvoiceCancelModal
          open
          invoiceNumber={invoiceNumber}
          busy={busy === "cancel"}
          onClose={() => {
            if (busy === "cancel") return;
            setCancelOpen(false);
          }}
          onConfirm={(reason) => {
            setCancelOpen(false);
            void run("cancel", { action: "cancel", reason });
          }}
        />
      ) : null}
    </div>
  );
}
