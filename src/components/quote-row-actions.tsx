"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Download,
  Eye,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Send,
  Upload,
  X,
} from "lucide-react";
import {
  buyerRequiredGaps,
  buyerRequiredMessage,
} from "@/lib/quote-buyer-required";
import { useToast } from "@/components/app-toast";
import {
  downloadQuotePdf,
  openPrintWindow,
  PRINT_BLOCKED_MESSAGE,
  printQuotePdf,
} from "@/lib/quote-pdf-client";
import {
  confirmZeroPricedExport,
  type ZeroPricedLineInput,
} from "@/lib/quote-zero-price";

import { QuotePdfPreviewModal } from "@/components/quote-pdf-preview-modal";
import { QuoteAttachmentsDialog } from "@/components/quote-attachments-dialog";

export type QuoteRowActionQuote = {
  id: string;
  quoteNumber: string;
  quoteName?: string | null;
  updatedAt?: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerCompany?: string | null;
  buyerAddress?: string | null;
  buyerState?: string | null;
};

export function QuoteRowActions({
  quote,
  lines = [],
  attachmentCount = 0,
  onOpenPreview,
}: {
  quote: QuoteRowActionQuote;
  lines?: ZeroPricedLineInput[];
  attachmentCount?: number;
  /** When set, list PDF preview is owned by the quotes table (URL + single modal). */
  onOpenPreview?: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<"print" | "download" | "email" | null>(null);
  const [error, setError] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUpdatedAt, setPreviewUpdatedAt] = useState(quote.updatedAt);
  const listPreview = Boolean(onOpenPreview);
  const [attachOpen, setAttachOpen] = useState(false);
  const [attached, setAttached] = useState(attachmentCount);
  const [sendTo, setSendTo] = useState(quote.buyerEmail);
  const [sendNote, setSendNote] = useState("");
  const [sending, setSending] = useState(false);

  const fileName = quote.quoteNumber || "quote";

  function exportBlockedMessage() {
    const gaps = buyerRequiredGaps(quote);
    if (gaps.length === 0) return "";
    return `${buyerRequiredMessage(gaps)} Open the quote to add them.`;
  }

  function guardExport(): boolean {
    const message = exportBlockedMessage();
    if (!message) return true;
    toast(message, "error");
    return false;
  }

  function allowZeroPricedExport(): boolean {
    return confirmZeroPricedExport(lines, (message) => window.confirm(message));
  }

  async function onPrint() {
    if (!guardExport()) return;
    const popup = openPrintWindow();
    if (popup.blocked || !popup.win) {
      toast(PRINT_BLOCKED_MESSAGE, "error");
      return;
    }
    if (!allowZeroPricedExport()) {
      popup.win.close();
      return;
    }
    setBusy("print");
    try {
      await printQuotePdf(quote.id, popup);
    } catch (e) {
      if (popup.win && !popup.win.closed) popup.win.close();
      toast(e instanceof Error ? e.message : "Print failed", "error");
    } finally {
      setBusy(null);
    }
  }

  async function onDownload() {
    if (!guardExport()) return;
    if (!allowZeroPricedExport()) return;
    setBusy("download");
    try {
      await downloadQuotePdf(quote.id, fileName);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Download failed", "error");
    } finally {
      setBusy(null);
    }
  }

  async function openPreview() {
    try {
      const res = await fetch(`/api/quotes/${encodeURIComponent(quote.id)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { updatedAt?: string };
        if (data.updatedAt) setPreviewUpdatedAt(data.updatedAt);
      }
    } catch {
      // Fall back to the list row timestamp.
    }
    if (listPreview) {
      onOpenPreview?.();
      return;
    }
    setPreviewOpen(true);
  }

  function openEmail() {
    setSendTo(quote.buyerEmail.trim());
    setSendNote("");
    setWhatsAppOpen(false);
    if (!guardExport()) return;
    setError("");
    setEmailOpen(true);
  }

  function openWhatsApp() {
    setSendTo(quote.buyerPhone.trim());
    setSendNote("");
    setEmailOpen(false);
    if (!guardExport()) return;
    setError("");
    setWhatsAppOpen(true);
  }

  async function sendQuote(channel: "EMAIL" | "WHATSAPP") {
    const to = sendTo.trim();
    if (!to) {
      setError(channel === "EMAIL" ? "Enter an email address" : "Enter a WhatsApp number");
      return;
    }
    if (!guardExport()) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/quotes/${quote.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          to,
          note: sendNote.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Send failed");
      }
      setEmailOpen(false);
      setWhatsAppOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Send failed");
    } finally {
      setSending(false);
    }
  }

  const btn =
    "inline-flex h-6 w-6 items-center justify-center rounded-md text-mid-green hover:bg-light-green/25 disabled:opacity-40";

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-0.5">
        <Link href={`/quotes/${quote.id}`} className={btn} title="Edit">
          <Pencil className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">Edit</span>
        </Link>
        <button
          type="button"
          className={btn}
          title="Preview"
          onClick={openPreview}
        >
          <Eye className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">Preview</span>
        </button>
        <button
          type="button"
          className={`${btn} relative`}
          title="Attach note, screenshot, or file"
          onClick={() => setAttachOpen(true)}
        >
          <Upload className="h-4 w-4" strokeWidth={1.5} />
          {attached > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 min-w-3 rounded-full bg-mid-green px-0.5 text-[9px] leading-3 text-background">
              {attached > 9 ? "9+" : attached}
            </span>
          ) : null}
          <span className="sr-only">Upload</span>
        </button>
        <button type="button" className={btn} title="Print" disabled={busy !== null} onClick={() => void onPrint()}>
          <Printer className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">Print</span>
        </button>
        <button type="button" className={btn} title="Email" disabled={busy !== null} onClick={openEmail}>
          <Mail className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">Email</span>
        </button>
        <button
          type="button"
          className={btn}
          title="WhatsApp"
          onClick={openWhatsApp}
        >
          <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">WhatsApp</span>
        </button>
        <button
          type="button"
          className={btn}
          title="Download"
          disabled={busy !== null}
          onClick={() => void onDownload()}
        >
          <Download className="h-4 w-4" strokeWidth={1.5} />
          <span className="sr-only">Download</span>
        </button>
      </div>

      {emailOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`email-quote-${quote.id}`}
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={`email-quote-${quote.id}`} className="text-lg font-semibold">
                  Email quote
                </h2>
                <p className="mt-1 text-sm text-mid-green">
                  {quote.quoteNumber}
                  {quote.quoteName ? ` · ${quote.quoteName}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailOpen(false)}
                className="rounded-lg p-1 hover:bg-light-green/20"
                aria-label="Close"
              >
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <div className="mt-5 space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">Email</span>
                <input
                  type="email"
                  value={sendTo}
                  onChange={(e) => setSendTo(e.target.value)}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                  placeholder="buyer@example.com"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">Note (optional)</span>
                <textarea
                  value={sendNote}
                  onChange={(e) => setSendNote(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                />
              </label>
              {error ? <p className="text-sm text-dark-primary">{error}</p> : null}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmailOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-mid-green hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendQuote("EMAIL")}
                className="inline-flex items-center gap-2 rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
              >
                <Send className="h-4 w-4" strokeWidth={1.5} />
                {sending ? "Sending…" : "Send quote"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!listPreview && previewOpen ? (
        <QuotePdfPreviewModal
          quoteId={quote.id}
          quoteNumber={quote.quoteNumber}
          quoteName={quote.quoteName}
          quoteUpdatedAt={previewUpdatedAt}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}

      {attachOpen ? (
        <QuoteAttachmentsDialog
          quoteId={quote.id}
          quoteNumber={quote.quoteNumber}
          quoteName={quote.quoteName}
          open={attachOpen}
          onClose={() => setAttachOpen(false)}
          onCountChange={setAttached}
        />
      ) : null}

      {whatsAppOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`whatsapp-quote-${quote.id}`}
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={`whatsapp-quote-${quote.id}`} className="text-lg font-semibold">
                  WhatsApp quote
                </h2>
                <p className="mt-1 text-sm text-mid-green">
                  {quote.quoteNumber}
                  {quote.quoteName ? ` · ${quote.quoteName}` : ""}. Delivery
                  only works if this number has messaged the business WhatsApp
                  in the last 24 hours.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppOpen(false)}
                className="rounded-lg p-1 hover:bg-light-green/20"
                aria-label="Close"
              >
                <X className="h-5 w-5 text-mid-green" />
              </button>
            </div>
            <div className="mt-5 space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">WhatsApp number</span>
                <input
                  value={sendTo}
                  onChange={(e) => setSendTo(e.target.value)}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                  placeholder="+919876543210"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-mid-green">Note (optional)</span>
                <textarea
                  value={sendNote}
                  onChange={(e) => setSendNote(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                />
              </label>
              {error ? <p className="text-sm text-dark-primary">{error}</p> : null}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWhatsAppOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-mid-green hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendQuote("WHATSAPP")}
                className="inline-flex items-center gap-2 rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
              >
                <Send className="h-4 w-4" strokeWidth={1.5} />
                {sending ? "Sending…" : "Send quote"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
