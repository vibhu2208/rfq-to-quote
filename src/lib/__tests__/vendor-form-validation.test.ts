import { describe, expect, it } from "vitest";
import {
  applyVendorContactPrimaryChange,
  normalizeVendorContactPrimaries,
  vendorFormFieldErrors,
  vendorFormIsValid,
} from "@/lib/vendor-form-validation";

describe("vendorFormFieldErrors", () => {
  const base = {
    name: "Acme Supplies",
    email: "",
    phone: "",
    whatsappId: "",
    contacts: [],
  };

  it("requires vendor name", () => {
    expect(vendorFormFieldErrors({ ...base, name: "   " }).name).toMatch(
      /required/i
    );
    expect(vendorFormIsValid({ ...base, name: "" })).toBe(false);
  });

  it("rejects invalid vendor email and phone", () => {
    const errors = vendorFormFieldErrors({
      ...base,
      email: "a@",
      phone: "12ab",
    });
    expect(errors.email).toBeTruthy();
    expect(errors.phone).toMatch(/digits/i);
  });

  it("validates POC rows when filled", () => {
    const errors = vendorFormFieldErrors({
      ...base,
      contacts: [{ name: "Bob", email: "bad@", phone: "12" }],
    });
    expect(errors["contacts.0.email"]).toBeTruthy();
    expect(errors["contacts.0.phone"]).toBeTruthy();
  });

  it("validates WhatsApp number with vendor phone rules", () => {
    expect(
      vendorFormFieldErrors({
        ...base,
        whatsappId: "9350018200/9311663813",
      }).whatsappId
    ).toBeUndefined();
    expect(
      vendorFormFieldErrors({ ...base, whatsappId: "abc" }).whatsappId
    ).toMatch(/digits/i);
  });

  it("can omit name-required for initial Add vendor UI", () => {
    expect(
      vendorFormFieldErrors(
        { ...base, name: "   " },
        { showNameRequired: false }
      ).name
    ).toBeUndefined();
    expect(vendorFormIsValid({ ...base, name: "" })).toBe(false);
  });
});

describe("applyVendorContactPrimaryChange", () => {
  it("does not allow clearing the only primary POC", () => {
    const contacts = applyVendorContactPrimaryChange(
      [
        { name: "a", isPrimary: true },
        { name: "b", isPrimary: false },
      ],
      0,
      false
    );
    expect(contacts.map((c) => c.isPrimary)).toEqual([true, false]);
  });

  it("moves primary to the checked row", () => {
    const contacts = applyVendorContactPrimaryChange(
      [
        { name: "a", isPrimary: true },
        { name: "b", isPrimary: false },
      ],
      1,
      true
    );
    expect(contacts.map((c) => c.isPrimary)).toEqual([false, true]);
  });
});

describe("normalizeVendorContactPrimaries", () => {
  it("keeps only the first primary flag", () => {
    const rows = normalizeVendorContactPrimaries([
      { name: "a", isPrimary: true },
      { name: "b", isPrimary: true },
    ]);
    expect(rows.map((r) => r.isPrimary)).toEqual([true, false]);
  });

  it("defaults to index 0 when none marked primary", () => {
    const rows = normalizeVendorContactPrimaries([
      { name: "a", isPrimary: false },
      { name: "b", isPrimary: false },
    ]);
    expect(rows.map((r) => r.isPrimary)).toEqual([true, false]);
  });
});