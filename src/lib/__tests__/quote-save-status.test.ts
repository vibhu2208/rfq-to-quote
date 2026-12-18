import { describe, expect, it } from "vitest";
import {
  deriveQuoteSaveStatus,
  quoteSaveStatusLabel,
  quoteSaveStatusShowsRetry,
  quoteSaveStatusShowsSaved,
  quoteSaveStatusToneClass,
} from "@/lib/quote-save-status";

const clean = {
  hydrated: true,
  hasBaseline: true,
  isDirty: false,
  isSaving: false,
  hasSaveError: false,
  hasConflict: false,
  isNewQuote: false,
};

describe("deriveQuoteSaveStatus", () => {
  it("returns saved only when clean and not dirty", () => {
    expect(deriveQuoteSaveStatus(clean)).toBe("saved");
    expect(quoteSaveStatusShowsSaved("saved")).toBe(true);
    expect(quoteSaveStatusLabel("saved")).toBe("Saved");
  });

  it("never treats saved as coexisting with dirty state", () => {
    const status = deriveQuoteSaveStatus({ ...clean, isDirty: true });
    expect(status).toBe("unsaved");
    expect(quoteSaveStatusShowsSaved(status)).toBe(false);
    expect(quoteSaveStatusLabel(status)).toBe("Unsaved");
  });

  it("prefers saving over dirty and saved", () => {
    expect(
      deriveQuoteSaveStatus({
        ...clean,
        isDirty: true,
        isSaving: true,
      })
    ).toBe("saving");
    expect(quoteSaveStatusShowsSaved("saving")).toBe(false);
    expect(quoteSaveStatusLabel("saving")).toBe("Saving…");
  });

  it("prefers conflict over error and unsaved", () => {
    expect(
      deriveQuoteSaveStatus({
        ...clean,
        isDirty: true,
        hasSaveError: true,
        hasConflict: true,
      })
    ).toBe("conflict");
  });

  it("returns error with retry affordance when save failed", () => {
    const status = deriveQuoteSaveStatus({
      ...clean,
      isDirty: true,
      hasSaveError: true,
    });
    expect(status).toBe("error");
    expect(quoteSaveStatusLabel(status)).toBe("Unsaved changes");
    expect(quoteSaveStatusShowsRetry(status)).toBe(true);
    expect(quoteSaveStatusShowsSaved(status)).toBe(false);
  });

  it("returns error even when payload matches baseline after a failed save", () => {
    const status = deriveQuoteSaveStatus({
      ...clean,
      isDirty: false,
      hasSaveError: true,
    });
    expect(status).toBe("error");
    expect(quoteSaveStatusShowsSaved(status)).toBe(false);
  });

  it("marks new quotes as unsaved until persisted", () => {
    expect(
      deriveQuoteSaveStatus({
        ...clean,
        isNewQuote: true,
        isDirty: false,
      })
    ).toBe("unsaved");
  });

  it("is unsaved before hydration baseline exists", () => {
    expect(
      deriveQuoteSaveStatus({
        ...clean,
        hydrated: false,
        hasBaseline: false,
      })
    ).toBe("unsaved");
  });
});

describe("quoteSaveStatusToneClass (KAN-220)", () => {
  it("uses amber for pending unsaved edits, red only for error and conflict", () => {
    expect(quoteSaveStatusToneClass("unsaved")).toBe("bg-amber-50 text-amber-800");
    expect(quoteSaveStatusToneClass("error")).toBe("bg-red-50 text-red-800");
    expect(quoteSaveStatusToneClass("conflict")).toBe("bg-red-50 text-red-800");
    expect(quoteSaveStatusToneClass("saving")).toBe(
      "bg-light-green/30 text-dark-secondary"
    );
    expect(quoteSaveStatusToneClass("saved")).toBe(
      "bg-light-green/25 text-dark-secondary"
    );
  });
});