"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import {
  publicRfqFormCanSubmit,
  publicRfqFormFieldErrors,
  type PublicRfqFormDraft,
  type PublicRfqFormTouched,
} from "@/lib/public-rfq-form-validation";

const emptyDraft: PublicRfqFormDraft = {
  company: "",
  contactName: "",
  productNeeded: "",
  email: "",
  phone: "",
  quantity: "",
  notes: "",
};

export default function PublicRequestPage() {
  const [draft, setDraft] = useState<PublicRfqFormDraft>(emptyDraft);
  const [touched, setTouched] = useState<PublicRfqFormTouched>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const fieldErrors = useMemo(
    () => publicRfqFormFieldErrors(draft, { touched, submitAttempted }),
    [draft, touched, submitAttempted]
  );

  const canSubmit = publicRfqFormCanSubmit(draft) && !loading;

  function markTouched(field: keyof PublicRfqFormTouched) {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitAttempted(true);
    const errors = publicRfqFormFieldErrors(draft, {
      touched,
      submitAttempted: true,
    });
    if (Object.keys(errors).length > 0 || !publicRfqFormCanSubmit(draft)) {
      return;
    }
    setLoading(true);
    setError("");
    const form = new FormData();
    form.set("company", draft.company.trim());
    form.set("contactName", draft.contactName.trim());
    form.set("email", draft.email.trim());
    form.set("phone", draft.phone.trim());
    form.set("productNeeded", draft.productNeeded.trim());
    form.set("quantity", draft.quantity.trim());
    form.set("notes", draft.notes.trim());
    const res = await fetch("/api/public/rfq", { method: "POST", body: form });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Submission failed");
      return;
    }
    setDone(true);
    setDraft(emptyDraft);
    setTouched({});
    setSubmitAttempted(false);
  }

  return (
    <div className="min-h-screen bg-background px-4 py-12">
      <div className="mx-auto max-w-lg">
        <p className="text-sm font-medium text-mid-green">QuoteFlow</p>
        <h1 className="mt-2 text-3xl font-semibold text-dark-primary">Request a quote</h1>
        <p className="mt-2 text-sm text-mid-green">
          Tell us what you need — we&apos;ll get back with pricing.
        </p>

        {done ? (
          <div className="mt-8 rounded-xl bg-white/60 p-6 shadow-[0_8px_30px_rgba(11,43,38,0.08)]">
            <p className="font-medium text-dark-primary">Request received</p>
            <p className="mt-2 text-sm text-mid-green">
              Thanks — your RFQ is in our inbox. We&apos;ll follow up soon.
            </p>
            <button
              type="button"
              onClick={() => setDone(false)}
              className="mt-4 text-sm text-mid-green underline"
            >
              Submit another
            </button>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            noValidate
            className="mt-8 space-y-4 rounded-xl bg-white/60 p-6 shadow-[0_8px_30px_rgba(11,43,38,0.08)]"
          >
            <label className="block text-sm">
              <span className="mb-1.5 block text-dark-secondary">Company</span>
              <input
                name="company"
                value={draft.company}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, company: e.target.value }))
                }
                className="w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-dark-secondary">Contact name *</span>
              <input
                name="contactName"
                value={draft.contactName}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, contactName: e.target.value }))
                }
                onBlur={() => markTouched("contactName")}
                className={`w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green${
                  fieldErrors.contactName ? " ring-1 ring-red-500/50" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.contactName)}
              />
              {fieldErrors.contactName ? (
                <span className="mt-1 block text-[11px] text-red-600" role="alert">
                  {fieldErrors.contactName}
                </span>
              ) : null}
            </label>
            <p className="text-xs text-mid-green/90">
              Provide at least one of email or phone so we can send your quote and follow up.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-dark-secondary">Email</span>
                <input
                  name="email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                  onBlur={() => markTouched("email")}
                  className={`w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green${
                    fieldErrors.email ? " ring-1 ring-red-500/50" : ""
                  }`}
                  aria-invalid={Boolean(fieldErrors.email)}
                />
                {fieldErrors.email ? (
                  <span className="mt-1 block text-[11px] text-red-600" role="alert">
                    {fieldErrors.email}
                  </span>
                ) : null}
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-dark-secondary">Phone</span>
                <input
                  name="phone"
                  value={draft.phone}
                  onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                  onBlur={() => markTouched("phone")}
                  className={`w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green${
                    fieldErrors.phone ? " ring-1 ring-red-500/50" : ""
                  }`}
                  aria-invalid={Boolean(fieldErrors.phone)}
                />
                {fieldErrors.phone ? (
                  <span className="mt-1 block text-[11px] text-red-600" role="alert">
                    {fieldErrors.phone}
                  </span>
                ) : null}
              </label>
            </div>
            <label className="block text-sm">
              <span className="mb-1.5 block text-dark-secondary">
                Product / service needed *
              </span>
              <textarea
                name="productNeeded"
                rows={3}
                value={draft.productNeeded}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, productNeeded: e.target.value }))
                }
                onBlur={() => markTouched("productNeeded")}
                className={`w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green${
                  fieldErrors.productNeeded ? " ring-1 ring-red-500/50" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.productNeeded)}
              />
              {fieldErrors.productNeeded ? (
                <span className="mt-1 block text-[11px] text-red-600" role="alert">
                  {fieldErrors.productNeeded}
                </span>
              ) : null}
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-dark-secondary">Quantity</span>
              <input
                name="quantity"
                inputMode="numeric"
                min={1}
                value={draft.quantity}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, quantity: e.target.value }))
                }
                onBlur={() => markTouched("quantity")}
                className={`w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green${
                  fieldErrors.quantity ? " ring-1 ring-red-500/50" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.quantity)}
              />
              {fieldErrors.quantity ? (
                <span className="mt-1 block text-[11px] text-red-600" role="alert">
                  {fieldErrors.quantity}
                </span>
              ) : null}
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-dark-secondary">Notes</span>
              <textarea
                name="notes"
                rows={2}
                value={draft.notes}
                onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                className="w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 outline-none focus:border-mid-green"
              />
            </label>
            {error ? <p className="text-sm text-dark-primary">{error}</p> : null}
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full rounded-lg bg-mid-green px-4 py-2.5 font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
            >
              {loading ? "Sending…" : "Submit request"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-mid-green">
          <Link href="/login" className="underline">
            Team login
          </Link>
        </p>
      </div>
    </div>
  );
}