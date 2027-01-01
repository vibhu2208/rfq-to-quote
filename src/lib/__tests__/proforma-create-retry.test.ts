import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { AccountingError } from "@/lib/accounting/errors";
import {
  PROFORMA_CREATE_MAX_ATTEMPTS,
  withProformaNumberCollisionRetry,
} from "@/lib/accounting/proforma-create-retry";

function p2002ProformaNumber() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint", {
    code: "P2002",
    clientVersion: "test",
    meta: { target: ["gstRegistrationId", "number"] },
  });
}

describe("withProformaNumberCollisionRetry (KAN-248)", () => {
  it("retries the whole create up to 3 times then returns friendly 409", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(p2002ProformaNumber())
      .mockRejectedValueOnce(p2002ProformaNumber())
      .mockRejectedValueOnce(p2002ProformaNumber());

    await expect(withProformaNumberCollisionRetry(fn)).rejects.toMatchObject({
      code: "PROFORMA_NUMBER_COLLISION",
      status: 409,
      message: expect.stringMatching(/try again/i),
    });
    expect(fn).toHaveBeenCalledTimes(PROFORMA_CREATE_MAX_ATTEMPTS);
  });

  it("succeeds on a later attempt after P2002", async () => {
    const created = { id: "pi-1", number: "PI0009" };
    const fn = vi
      .fn()
      .mockRejectedValueOnce(p2002ProformaNumber())
      .mockResolvedValueOnce(created);

    await expect(withProformaNumberCollisionRetry(fn)).resolves.toEqual(created);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry other accounting errors", async () => {
    const err = new AccountingError("Already exists", "QUOTE_ALREADY_HAS_PROFORMA", 409);
    const fn = vi.fn().mockRejectedValueOnce(err);

    await expect(withProformaNumberCollisionRetry(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});