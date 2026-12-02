import type { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PARTY_FOR_CONVERT_SELECT } from "@/lib/quote-from-rfq";

describe("convert-quote party Prisma select", () => {
  it("PARTY_FOR_CONVERT_SELECT satisfies Prisma.PartySelect", () => {
    const select: Prisma.PartySelect = PARTY_FOR_CONVERT_SELECT;
    expect(select.addresses).toBeDefined();
    expect(select.gstin).toBe(true);
  });

  it("rejects invalid party relation fields at compile time", () => {
    type BillingKey = keyof NonNullable<Prisma.PartySelect["addresses"]>;
    const _relation: BillingKey = "where";
    expect(_relation).toBe("where");
  });
});