import { describe, expect, it } from "vitest";
import {
  quoteBeforeUnloadGuardStatus,
  shouldQuoteEditorWarnBeforeUnload,
} from "@/lib/quote-before-unload-guard";

const savedBaseline = {
  hydrated: true,
  hasBaseline: true,
  dirtyPayloadJson: '{"a":1}',
  lastSavedJson: '{"a":1}',
  isSaving: false,
  hasSaveError: false,
  hasConflict: false,
  isNewQuote: false,
};

describe("shouldQuoteEditorWarnBeforeUnload", () => {
  it("warns when dirty, saving, or error", () => {
    expect(shouldQuoteEditorWarnBeforeUnload("unsaved")).toBe(true);
    expect(shouldQuoteEditorWarnBeforeUnload("saving")).toBe(true);
    expect(shouldQuoteEditorWarnBeforeUnload("error")).toBe(true);
    expect(shouldQuoteEditorWarnBeforeUnload("conflict")).toBe(true);
  });

  it("does not warn when saved", () => {
    expect(shouldQuoteEditorWarnBeforeUnload("saved")).toBe(false);
  });
});

describe("quoteBeforeUnloadGuardStatus", () => {
  it("matches saved when payload equals baseline and nothing in flight", () => {
    const status = quoteBeforeUnloadGuardStatus(savedBaseline);
    expect(status).toBe("saved");
    expect(shouldQuoteEditorWarnBeforeUnload(status)).toBe(false);
  });

  it("warns when dirty payload differs from baseline", () => {
    const status = quoteBeforeUnloadGuardStatus({
      ...savedBaseline,
      dirtyPayloadJson: '{"a":2}',
    });
    expect(status).toBe("unsaved");
    expect(shouldQuoteEditorWarnBeforeUnload(status)).toBe(true);
  });

  it("does not warn when payloads match and nothing is in flight", () => {
    const status = quoteBeforeUnloadGuardStatus({
      ...savedBaseline,
      isSaving: false,
      hasSaveError: false,
      hasConflict: false,
    });
    expect(status).toBe("saved");
    expect(shouldQuoteEditorWarnBeforeUnload(status)).toBe(false);
  });

  it("warns while saving even if payloads match", () => {
    const status = quoteBeforeUnloadGuardStatus({
      ...savedBaseline,
      isSaving: true,
    });
    expect(status).toBe("saving");
    expect(shouldQuoteEditorWarnBeforeUnload(status)).toBe(true);
  });

  it("warns on save error when clean", () => {
    const status = quoteBeforeUnloadGuardStatus({
      ...savedBaseline,
      hasSaveError: true,
    });
    expect(status).toBe("error");
    expect(shouldQuoteEditorWarnBeforeUnload(status)).toBe(true);
  });
});