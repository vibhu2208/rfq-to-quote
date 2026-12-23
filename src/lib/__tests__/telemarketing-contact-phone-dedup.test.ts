import { describe, expect, it, vi } from "vitest";
import {
  findTelemarketingContactWithPhoneKey,
  telemarketingDuplicatePhoneMessage,
  telemarketingPhoneDedupKey,
} from "@/lib/telemarketing/contact-phone-dedup";

describe("telemarketingPhoneDedupKey", () => {
  it("normalizes Indian phones like import CSV parsing", () => {
    expect(telemarketingPhoneDedupKey("+91 98765 43210")).toBe("9876543210");
    expect(telemarketingPhoneDedupKey("09876543210")).toBe("9876543210");
    expect(telemarketingPhoneDedupKey("919876543210")).toBe("9876543210");
  });

  it("uses last 10 digits when import normalizer rejects length", () => {
    expect(telemarketingPhoneDedupKey("12345678901234")).toBe("5678901234");
  });
});

describe("telemarketingDuplicatePhoneMessage", () => {
  it("names the existing contact", () => {
    expect(telemarketingDuplicatePhoneMessage("Acme Buyer")).toBe(
      "Phone number already in use by Acme Buyer"
    );
    expect(telemarketingDuplicatePhoneMessage("  ")).toBe(
      "Phone number already in use by Unnamed contact"
    );
  });
});

describe("findTelemarketingContactWithPhoneKey", () => {
  it("matches stored phones by normalized key", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: "c1", name: "Jane Doe", phone: "+91 98765 43210" },
      { id: "c2", name: "Other", phone: "9000000000" },
    ]);
    const db = { telemarketingContact: { findMany } };

    const hit = await findTelemarketingContactWithPhoneKey(db, "9876543210");
    expect(hit).toEqual({ id: "c1", name: "Jane Doe" });
    expect(findMany).toHaveBeenCalledWith({
      where: { archivedAt: null, phone: { not: "" } },
      select: { id: true, name: true, phone: true },
    });
  });

  it("returns null when no phone key matches", async () => {
    const db = {
      telemarketingContact: {
        findMany: vi.fn().mockResolvedValue([{ id: "c1", name: "Jane", phone: "9000000000" }]),
      },
    };
    await expect(findTelemarketingContactWithPhoneKey(db, "9876543210")).resolves.toBeNull();
  });
});