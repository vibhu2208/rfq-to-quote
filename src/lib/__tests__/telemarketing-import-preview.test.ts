import { describe, expect, it } from "vitest";
import { mapImportRow, summarizeImportRows } from "@/lib/telemarketing/import-preview";

const mapping = { name: "Contact", company: "Org", role: "", phone: "Mobile", email: "Mail" };

describe("mapImportRow", () => {
  it("maps CSV columns to contact fields and trims values", () => {
    expect(
      mapImportRow({ Contact: " Ravi ", Org: "Acme", Mobile: "98765", Mail: "" }, mapping)
    ).toEqual({ name: "Ravi", company: "Acme", role: "", phone: "98765", email: "" });
  });

  it("returns empty strings for unmapped or missing columns", () => {
    expect(mapImportRow({}, mapping)).toEqual({
      name: "",
      company: "",
      role: "",
      phone: "",
      email: "",
    });
  });
});

describe("summarizeImportRows", () => {
  it("counts rows missing both phone and email as skipped", () => {
    const rows = [
      { Contact: "A", Mobile: "1", Mail: "" },
      { Contact: "B", Mobile: "", Mail: "b@x.com" },
      { Contact: "C", Mobile: " ", Mail: "" },
    ];
    expect(summarizeImportRows(rows, mapping)).toEqual({ total: 3, importable: 2, skipped: 1 });
  });

  it("skips everything when neither phone nor email is mapped", () => {
    const rows = [{ Contact: "A", Mobile: "1" }];
    expect(
      summarizeImportRows(rows, { ...mapping, phone: "", email: "" })
    ).toEqual({ total: 1, importable: 0, skipped: 1 });
  });
});
