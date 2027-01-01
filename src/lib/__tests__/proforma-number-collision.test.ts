import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { isProformaGstNumberUniqueViolation } from "@/lib/accounting/invoices";

describe("proforma gst number collision (KAN-248)", () => {
  it("detects P2002 on gstRegistrationId + number", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["gstRegistrationId", "number"] },
    });
    expect(isProformaGstNumberUniqueViolation(err)).toBe(true);
  });

  it("ignores unrelated unique violations", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["email"] },
    });
    expect(isProformaGstNumberUniqueViolation(err)).toBe(false);
  });
});