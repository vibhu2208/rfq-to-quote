import { describe, expect, it } from "vitest";
import {
  dedupeRecoreContacts,
  formatRecoreGreeting,
  resolveRecoreContactIds,
} from "@/lib/vendor-outreach-contacts";

describe("dedupeRecoreContacts", () => {
  it("collapses duplicate Charu POC rows with same email while keeping distinct contacts", () => {
    const keptId = "charu-kept";
    const dupId = "charu-dup";
    const { contacts, aliasIdToKeptId } = dedupeRecoreContacts([
      {
        id: keptId,
        name: "Charu",
        email: "sales@adeptitsolutions.in",
        phone: "",
        role: "",
        isPrimary: true,
      },
      {
        id: dupId,
        name: "Charu",
        email: "sales@adeptitsolutions.in",
        phone: "",
        role: "Department POC",
        isPrimary: true,
      },
      {
        id: "praveen",
        name: "PRAVEEN",
        email: "praveen@adeptitsolutions.in",
        phone: "9876543210",
        role: "",
        isPrimary: false,
      },
    ]);

    expect(contacts).toHaveLength(2);
    expect(contacts[0]).toMatchObject({
      id: keptId,
      name: "Charu",
      email: "sales@adeptitsolutions.in",
      role: "Department POC",
      isPrimary: true,
    });
    expect(contacts[1].name).toBe("PRAVEEN");
    expect(aliasIdToKeptId.get(dupId)).toBe(keptId);
  });

  it("maps dropped duplicate ids via resolveRecoreContactIds", () => {
    const { aliasIdToKeptId } = dedupeRecoreContacts([
      { id: "a", name: "X", email: "same@test.in", isPrimary: true },
      { id: "b", name: "X", email: "same@test.in", isPrimary: true },
    ]);
    expect(resolveRecoreContactIds(["b", "b", "a"], aliasIdToKeptId)).toEqual([
      "a",
    ]);
  });
});

describe("formatRecoreGreeting", () => {
  it("deduplicates names case-insensitively preserving first casing", () => {
    expect(
      formatRecoreGreeting(
        [{ name: "Charu" }, { name: "charu" }, { name: "Praveen" }],
        "Vendor Co"
      )
    ).toBe("Charu, Praveen");
  });

  it("falls back to vendor name when recipient names are blank", () => {
    expect(
      formatRecoreGreeting([{ name: "" }, { name: "  " }], "Adept IT Solutions")
    ).toBe("Adept IT Solutions");
  });
});