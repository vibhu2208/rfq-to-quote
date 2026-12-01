import { describe, expect, it } from "vitest";
import {
  vendorContactColumnLines,
  vendorHasPoc,
  vendorIsUnmappedCategories,
} from "@/lib/vendor-poc-mapping";

/** Live Supabase shapes from production vendor directory (Dec 2026). */
const regimentVendor = {
  name: "107 Regiment",
  phone: null as string | null,
  email: null as string | null,
  contacts: [
    {
      name: "107 Regiment",
      phone: "",
      email: "",
    },
  ],
};

const regimentCategories = [
  { category: "Misc", subcategory: "" },
];

describe("vendor POC (live placeholder contacts)", () => {
  it("treats vendor-name-only contact with empty phone/email as no POC", () => {
    expect(vendorHasPoc(regimentVendor)).toBe(false);
    expect(vendorContactColumnLines(regimentVendor).primary).toBe("—");
  });

  it("counts real phone on vendor row as POC", () => {
    expect(
      vendorHasPoc({ ...regimentVendor, phone: "9876543210" })
    ).toBe(true);
  });

  it("counts trimmed contact email as POC", () => {
    expect(
      vendorHasPoc({
        name: "2NDS COMPUTERS",
        phone: null,
        email: null,
        contacts: [{ name: "2NDS COMPUTERS", phone: "", email: "sales@2nds.in" }],
      })
    ).toBe(true);
  });
});

describe("vendor unmapped (Misc-only category)", () => {
  it("flags Misc with empty subcategory as unmapped", () => {
    expect(vendorIsUnmappedCategories(regimentCategories)).toBe(true);
  });

  it("flags real subcategory as mapped", () => {
    expect(
      vendorIsUnmappedCategories([{ category: "Networking", subcategory: "Switch" }])
    ).toBe(false);
  });
});