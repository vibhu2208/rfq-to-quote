/** Buyer fields edited inside the quote Buyer details dialog. */
export type QuoteBuyerDialogDraft = {
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin: string;
  withGst: boolean;
};

export type QuoteBuyerDialogDraftFormSlice = QuoteBuyerDialogDraft;

export function snapshotBuyerDialogDraftFromForm(
  form: QuoteBuyerDialogDraftFormSlice
): QuoteBuyerDialogDraft {
  return {
    buyerName: form.buyerName ?? "",
    buyerCompany: form.buyerCompany ?? "",
    buyerEmail: form.buyerEmail ?? "",
    buyerPhone: form.buyerPhone ?? "",
    buyerState: form.buyerState ?? "",
    buyerAddress: form.buyerAddress ?? "",
    buyerGstin: form.buyerGstin ?? "",
    withGst: form.withGst ?? true,
  };
}

export function patchBuyerDialogDraft(
  draft: QuoteBuyerDialogDraft,
  patch: Partial<QuoteBuyerDialogDraft>
): QuoteBuyerDialogDraft {
  return { ...draft, ...patch };
}

export function applyBuyerDialogDraftToForm<T extends QuoteBuyerDialogDraftFormSlice>(
  form: T,
  draft: QuoteBuyerDialogDraft
): T {
  return {
    ...form,
    buyerName: draft.buyerName,
    buyerCompany: draft.buyerCompany,
    buyerEmail: draft.buyerEmail,
    buyerPhone: draft.buyerPhone,
    buyerState: draft.buyerState,
    buyerAddress: draft.buyerAddress,
    buyerGstin: draft.buyerGstin,
    withGst: draft.withGst,
  };
}

/** True when buyer fields on `form` match the dialog draft (discard is a no-op for form). */
export function buyerDialogDraftMatchesForm(
  draft: QuoteBuyerDialogDraft,
  form: QuoteBuyerDialogDraftFormSlice
): boolean {
  const snap = snapshotBuyerDialogDraftFromForm(form);
  return (
    draft.buyerName === snap.buyerName &&
    draft.buyerCompany === snap.buyerCompany &&
    draft.buyerEmail === snap.buyerEmail &&
    draft.buyerPhone === snap.buyerPhone &&
    draft.buyerState === snap.buyerState &&
    draft.buyerAddress === snap.buyerAddress &&
    draft.buyerGstin === snap.buyerGstin &&
    draft.withGst === snap.withGst
  );
}

/** Drop dialog edits; `form` is unchanged. */
export function discardBuyerDialogDraft(
  _draft: QuoteBuyerDialogDraft,
  form: QuoteBuyerDialogDraftFormSlice
): QuoteBuyerDialogDraftFormSlice {
  return form;
}