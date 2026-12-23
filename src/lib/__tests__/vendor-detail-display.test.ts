import { describe, expect, it } from "vitest";
import {
  countVendorPocs,
  normalizeDisplayContactPrimaries,
  resolveVendorDisplayContact,
  visibleVendorContacts,
} from "@/lib/vendor-detail-display";
import { serializeVendorContacts } from "@/lib/vendor-schema";
import { vendorContactColumnLines } from "@/lib/vendor-poc-mapping";

const abcEnterprises = {
  name: "ABC ENTERPRISES",
  phone: "",
  email: "",
  contacts: [
    { name: "POC 1", phone: "8888888888", email: "abc@gmail.com", isPrimary: true },
    { name: "POC 2", phone: "9999999999", email: "", isPrimary: true },
    { name: "POC 3", phone: "", email: "poc3@test.com", isPrimary: true },
    { name: "POC 4", phone: "7777777777", email: "", isPrimary: true },
    { name: "", phone: "", email: "", role: "", isPrimary: false },
  ],
};

describe("resolveVendorDisplayContact", () => {
  it("falls back to first visible contact phone/email when vendor fields are empty", () => {
    const display = resolveVendorDisplayContact(abcEnterprises);
    expect(display.phone).toBe("8888888888");
    expect(display.email).toBe("abc@gmail.com");
  });

  it("matches vendor list contact column lines", () => {
    const display = resolveVendorDisplayContact(abcEnterprises);
    const col = vendorContactColumnLines(abcEnterprises);
    expect(col.primary).toBe(display.phone);
    expect(col.secondary).toBe(display.email);
  });

  it("prefers vendor-level phone and email when set", () => {
    const display = resolveVendorDisplayContact({
      name: "V",
      phone: "1111111111",
      email: "vendor@co.test",
      contacts: [{ name: "C", phone: "2222222222", email: "c@co.test" }],
    });
    expect(display).toEqual({ phone: "1111111111", email: "vendor@co.test" });
  });
});

describe("visibleVendorContacts and countVendorPocs", () => {
  it("drops blank contact rows so list POC count matches detail list length", () => {
    const visible = visibleVendorContacts(abcEnterprises.contacts);
    expect(visible).toHaveLength(4);
    expect(countVendorPocs(abcEnterprises.contacts)).toBe(4);
  });

  it("keeps a name-only contact row", () => {
    const contacts = [
      { name: "Named only", phone: "", email: "", role: "" },
      { name: "", phone: "", email: "", role: "" },
    ];
    expect(countVendorPocs(contacts)).toBe(1);
  });
});

describe("normalizeDisplayContactPrimaries", () => {
  it("leaves at most one primary when several are flagged in the DB", () => {
    const rows = normalizeDisplayContactPrimaries(
      abcEnterprises.contacts.filter((c) => c.name || c.phone || c.email)
    );
    expect(rows.filter((c) => c.isPrimary)).toHaveLength(1);
    expect(rows[0].isPrimary).toBe(true);
    expect(rows[1].isPrimary).toBe(false);
  });

  it("does not invent a primary when none is marked", () => {
    const rows = normalizeDisplayContactPrimaries([
      { name: "A", isPrimary: false },
      { name: "B", isPrimary: false },
    ]);
    expect(rows.every((c) => !c.isPrimary)).toBe(true);
  });
});

describe("serializeVendorContacts", () => {
  it("does not synthesize a company-level primary row when vendor phone/email are blank", () => {
    const rows = serializeVendorContacts([
      { name: "POC 1", phone: "8888888888", email: "abc@gmail.com", isPrimary: true },
      { name: "POC 2", phone: "9999999999", email: "", isPrimary: true },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.filter((c) => c.isPrimary)).toHaveLength(1);
  });

  it("drops blank rows so API contacts match visible POC count", () => {
    const rows = serializeVendorContacts(abcEnterprises.contacts);
    expect(rows).toHaveLength(4);
    expect(rows.length).toBe(countVendorPocs(abcEnterprises.contacts));
  });
});