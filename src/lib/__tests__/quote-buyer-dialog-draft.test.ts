import { describe, expect, it } from "vitest";
import {
  applyBuyerDialogDraftToForm,
  buyerDialogDraftMatchesForm,
  discardBuyerDialogDraft,
  patchBuyerDialogDraft,
  snapshotBuyerDialogDraftFromForm,
  type QuoteBuyerDialogDraft,
} from "@/lib/quote-buyer-dialog-draft";

const baseForm = {
  quoteName: "Q1",
  buyerName: "Alex",
  buyerCompany: "Acme Pvt Ltd",
  buyerEmail: "alex@acme.test",
  buyerPhone: "+919876543210",
  buyerState: "Karnataka",
  buyerAddress: "1 MG Road",
  buyerGstin: "29AAAAA0000A1Z5",
  withGst: true,
};

describe("snapshotBuyerDialogDraftFromForm", () => {
  it("copies all buyer dialog fields from form", () => {
    const draft = snapshotBuyerDialogDraftFromForm(baseForm);
    expect(draft).toEqual({
      buyerName: "Alex",
      buyerCompany: "Acme Pvt Ltd",
      buyerEmail: "alex@acme.test",
      buyerPhone: "+919876543210",
      buyerState: "Karnataka",
      buyerAddress: "1 MG Road",
      buyerGstin: "29AAAAA0000A1Z5",
      withGst: true,
    });
  });
});

describe("patchBuyerDialogDraft", () => {
  it("updates draft without mutating the original snapshot or form", () => {
    const form = { ...baseForm };
    const draft = snapshotBuyerDialogDraftFromForm(form);

    const next = patchBuyerDialogDraft(draft, {
      buyerCompany: "Half Typed Co",
      buyerAddress: "partial",
    });

    expect(next.buyerCompany).toBe("Half Typed Co");
    expect(next.buyerAddress).toBe("partial");
    expect(draft.buyerCompany).toBe("Acme Pvt Ltd");
    expect(form.buyerCompany).toBe("Acme Pvt Ltd");
    expect(buyerDialogDraftMatchesForm(draft, form)).toBe(true);
  });
});

describe("discardBuyerDialogDraft", () => {
  it("leaves form untouched when cancelling a half-filled draft", () => {
    const form = { ...baseForm };
    let draft = snapshotBuyerDialogDraftFromForm(form);
    draft = patchBuyerDialogDraft(draft, {
      buyerCompany: "Should not save",
      buyerState: "",
    });

    const afterDiscard = discardBuyerDialogDraft(draft, form);
    expect(afterDiscard).toEqual(form);
    expect(buyerDialogDraftMatchesForm(draft, form)).toBe(false);
  });
});

describe("applyBuyerDialogDraftToForm", () => {
  it("merges confirmed draft into form", () => {
    const form = { ...baseForm };
    const draft = patchBuyerDialogDraft(snapshotBuyerDialogDraftFromForm(form), {
      buyerCompany: "New Legal Name",
      buyerEmail: "billing@new.test",
      withGst: false,
    });

    const next = applyBuyerDialogDraftToForm(form, draft);
    expect(next.quoteName).toBe("Q1");
    expect(next.buyerCompany).toBe("New Legal Name");
    expect(next.buyerEmail).toBe("billing@new.test");
    expect(next.withGst).toBe(false);
    expect(next.buyerName).toBe("Alex");
  });

  it("matches form after apply", () => {
    const form = { ...baseForm };
    const draft: QuoteBuyerDialogDraft = {
      ...snapshotBuyerDialogDraftFromForm(form),
      buyerPhone: "9999999999",
    };
    const applied = applyBuyerDialogDraftToForm(form, draft);
    expect(buyerDialogDraftMatchesForm(draft, applied)).toBe(true);
  });
});