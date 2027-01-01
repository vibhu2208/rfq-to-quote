"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessageFromJson, readJsonResponse } from "@/lib/http";
import { ClientGstinGate } from "@/components/client-gstin-gate";
import {
  isProformaPaymentLocked,
  proformaPaymentStatusSummary,
  proformaRemainingBalance,
} from "@/lib/accounting/proforma-detail";

export function ProformaActions({
  id,
  proformaNumber,
  status,
  amountPaid,
  total,
  partyId,
  partyName,
  partyGstin,
  existingTaxInvoice,
}: {
  id: string;
  proformaNumber: string;
  status: string;
  amountPaid: number;
  total: number;
  partyId: string;
  partyName: string;
  partyGstin: string | null;
  existingTaxInvoice?: { id: string; number: string } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const remainingBalance = proformaRemainingBalance(total, amountPaid);
  const [payAmount, setPayAmount] = useState(
    remainingBalance > 0 ? String(remainingBalance) : ""
  );
  const [gstinCode, setGstinCode] = useState<string | null>(null);

  const hasGstin = Boolean((partyGstin || "").trim());
  const alreadyConverted = Boolean(existingTaxInvoice?.id);
  const needsGstinGate = !hasGstin && !alreadyConverted;
  const paymentLocked = isProformaPaymentLocked(total, amountPaid, alreadyConverted);
  const canConvert =
    amountPaid > 0 && hasGstin && !needsGstinGate && !alreadyConverted;

  async function runPdfAction(action: "pdf" | "print") {
    setBusy(action);
    setError("");
    try {
      const res = await fetch(`/api/proformas/${id}/pdf`);
      if (!res.ok) {
        const { data, parseError } = await readJsonResponse(res);
        throw new Error(errorMessageFromJson(data, parseError || "PDF generation failed"));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (action === "pdf") {
        const opened = window.open(url, "_blank");
        if (!opened) {
          const a = document.createElement("a");
          a.href = url;
          a.download = `${proformaNumber}.pdf`;
          a.click();
        }
      } else {
        const win = window.open(url, "_blank");
        if (!win) {
          throw new Error("Allow pop-ups to print this proforma.");
        }
        win.addEventListener("load", () => {
          try {
            win.focus();
            win.print();
          } catch {
            // User can print from the PDF tab.
          }
        });
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF failed");
    } finally {
      setBusy(null);
    }
  }

  async function run(action: "issue" | "convert" | "record_payment") {
    if (action === "convert" && alreadyConverted) {
      if (existingTaxInvoice?.id) {
        router.push(`/invoices/${existingTaxInvoice.id}`);
      }
      return;
    }
    if (action === "convert" && !hasGstin) {
      setError("Add the client GSTIN before creating the tax invoice.");
      setGstinCode("CLIENT_GSTIN_REQUIRED");
      return;
    }
    setBusy(action);
    setError("");
    setGstinCode(null);
    try {
      const body =
        action === "record_payment"
          ? { action, amount: Number(payAmount), method: "BANK_TRANSFER" }
          : { action };

      const res = await fetch(`/api/proformas/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const { data, parseError } = await readJsonResponse<{
        id?: string;
        error?: string;
        code?: string;
      }>(res);
      if (!res.ok) {
        const code =
          data && typeof data === "object" && "code" in data
            ? String((data as { code?: string }).code || "")
            : "";
        if (code === "CLIENT_GSTIN_REQUIRED") setGstinCode(code);
        if (code === "PROFORMA_ALREADY_CONVERTED" && existingTaxInvoice?.id) {
          router.push(`/invoices/${existingTaxInvoice.id}`);
          return;
        }
        throw new Error(errorMessageFromJson(data, parseError || `Request failed (${res.status})`));
      }
      if (action === "convert" && data?.id) {
        router.push(`/invoices/${data.id}`);
        return;
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {!alreadyConverted &&
      (needsGstinGate || gstinCode === "CLIENT_GSTIN_REQUIRED") ? (
        <ClientGstinGate
          partyId={partyId}
          partyName={partyName}
          onLinked={() => {
            setGstinCode(null);
            setError("");
            router.refresh();
          }}
        />
      ) : hasGstin ? (
        <p className="text-xs text-mid-green">
          Client GSTIN: <span className="font-mono">{partyGstin}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void runPdfAction("pdf")}
          className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10"
        >
          {busy === "pdf" ? "Preparing…" : "Download PDF"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void runPdfAction("print")}
          className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10"
        >
          {busy === "print" ? "Preparing…" : "Print"}
        </button>
        {status === "DRAFT" ? (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => run("issue")}
            className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10"
          >
            {busy === "issue" ? "Issuing…" : "Issue proforma"}
          </button>
        ) : null}
        {alreadyConverted && existingTaxInvoice ? (
          <Link
            href={`/invoices/${existingTaxInvoice.id}`}
            className="rounded-lg bg-mid-green px-3 py-1.5 text-sm text-background hover:bg-dark-secondary"
          >
            View tax invoice {existingTaxInvoice.number}
          </Link>
        ) : (
          <button
            type="button"
            disabled={!!busy || !canConvert}
            onClick={() => run("convert")}
            title={
              !hasGstin
                ? "Add client GSTIN first"
                : canConvert
                  ? "Create GST tax invoice"
                  : "Record payment first"
            }
            className="rounded-lg bg-mid-green px-3 py-1.5 text-sm text-background hover:bg-dark-secondary disabled:opacity-50"
          >
            {busy === "convert" ? "Converting…" : "Convert to tax invoice"}
          </button>
        )}
      </div>

      {status !== "DRAFT" && status !== "CANCELLED" ? (
        paymentLocked ? (
          <div className="rounded-lg border border-light-green/30 bg-white/50 p-3 text-sm text-mid-green">
            <p className="font-medium text-dark-primary">Payment</p>
            <p className="mt-1">
              {proformaPaymentStatusSummary(total, amountPaid, alreadyConverted)}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-light-green/30 bg-white/50 p-3">
            <label className="text-sm">
              Record payment
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={remainingBalance}
                className="mt-1 block w-40 rounded border border-light-green/40 bg-background px-2 py-1.5"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!!busy || !Number(payAmount)}
              onClick={() => run("record_payment")}
              className="rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm hover:bg-mid-green/10"
            >
              {busy === "record_payment" ? "Saving…" : "Save payment"}
            </button>
            <p className="w-full text-xs text-mid-green">
              Paid {amountPaid.toFixed(2)} of {total.toFixed(2)} (₹{remainingBalance.toFixed(2)}{" "}
              remaining). Tax invoice needs payment + client GSTIN.
            </p>
          </div>
        )
      ) : null}

      {existingTaxInvoice ? (
        <p className="text-xs text-mid-green">
          Tax invoice{" "}
          <a
            href={`/invoices/${existingTaxInvoice.id}`}
            className="font-medium text-dark-primary underline"
          >
            {existingTaxInvoice.number}
          </a>{" "}
          is linked to this proforma.
        </p>
      ) : null}

      {error ? <p className="text-sm text-dark-primary">{error}</p> : null}
    </div>
  );
}
