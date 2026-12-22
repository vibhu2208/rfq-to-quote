import {
  deriveQuoteSaveStatus,
  type QuoteSaveStatus,
} from "@/lib/quote-save-status";

/** Whether the quote editor header may block navigation / reload. */
export function shouldQuoteEditorWarnBeforeUnload(
  status: QuoteSaveStatus
): boolean {
  return status !== "saved";
}

export type QuoteBeforeUnloadGuardInput = {
  hydrated: boolean;
  hasBaseline: boolean;
  dirtyPayloadJson: string;
  lastSavedJson: string | null;
  isSaving: boolean;
  hasSaveError: boolean;
  hasConflict: boolean;
  isNewQuote: boolean;
};

/** Derive the same save status the header uses, for unload handlers (refs at event time). */
export function quoteBeforeUnloadGuardStatus(
  input: QuoteBeforeUnloadGuardInput
): QuoteSaveStatus {
  const isDirty =
    input.hasBaseline &&
    input.lastSavedJson != null &&
    input.dirtyPayloadJson !== input.lastSavedJson;
  return deriveQuoteSaveStatus({
    hydrated: input.hydrated,
    hasBaseline: input.hasBaseline,
    isDirty,
    isSaving: input.isSaving,
    hasSaveError: input.hasSaveError,
    hasConflict: input.hasConflict,
    isNewQuote: input.isNewQuote,
  });
}