export type QuoteSaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict";

export type DeriveQuoteSaveStatusInput = {
  /** Editor finished hydrating a save baseline from the loaded quote. */
  hydrated: boolean;
  /** A acknowledged + saved JSON baseline exists (existing or first autosave). */
  hasBaseline: boolean;
  /** Current edit payload differs from the last saved baseline. */
  isDirty: boolean;
  /** A save PATCH/POST is in flight. */
  isSaving: boolean;
  /** Last save attempt failed (non-conflict). */
  hasSaveError: boolean;
  /** Optimistic concurrency conflict (409). */
  hasConflict: boolean;
  /** Quote has not been persisted yet (no id). */
  isNewQuote: boolean;
};

/**
 * Single mutually-exclusive save state for the quote editor chrome.
 * Priority: saving → conflict → error → unsaved → saved (or unsaved for new quotes).
 */
export function deriveQuoteSaveStatus(
  input: DeriveQuoteSaveStatusInput
): QuoteSaveStatus {
  if (input.isSaving) return "saving";
  if (input.hasConflict) return "conflict";
  if (input.hasSaveError) return "error";
  if (input.isDirty) return "unsaved";
  if (!input.hydrated || !input.hasBaseline) return "unsaved";
  if (input.isNewQuote) return "unsaved";
  return "saved";
}

export function quoteSaveStatusLabel(status: QuoteSaveStatus): string {
  switch (status) {
    case "saving":
      return "Saving…";
    case "conflict":
      return "Conflict";
    case "error":
      return "Unsaved changes";
    case "unsaved":
      return "Unsaved";
    case "saved":
      return "Saved";
    default:
      return "Unsaved";
  }
}

/** Whether the header may show "Saved" — never true alongside dirty/saving/error. */
export function quoteSaveStatusShowsSaved(status: QuoteSaveStatus): boolean {
  return status === "saved";
}

export function quoteSaveStatusShowsRetry(status: QuoteSaveStatus): boolean {
  return status === "error";
}

export function quoteSaveStatusToneClass(status: QuoteSaveStatus): string {
  if (status === "error" || status === "conflict") {
    return "bg-red-50 text-red-800";
  }
  if (status === "unsaved") {
    return "bg-amber-50 text-amber-800";
  }
  if (status === "saving") {
    return "bg-light-green/30 text-dark-secondary";
  }
  return "bg-light-green/25 text-dark-secondary";
}