import { describe, expect, it } from "vitest";
import {
  isPersistedQuoteLineId,
  persistedQuoteLineIdFromKey,
} from "@/lib/quote-line-id";

describe("quote-line-id", () => {
  it("accepts Prisma cuid primary keys", () => {
    const cuid = "cmwmsw3sw0006sameid00000001";
    expect(isPersistedQuoteLineId(cuid)).toBe(true);
    expect(persistedQuoteLineIdFromKey(cuid)).toBe(cuid);
  });

  it("accepts UUID line ids (integration fixtures)", () => {
    const uuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(isPersistedQuoteLineId(uuid)).toBe(true);
    expect(persistedQuoteLineIdFromKey(uuid)).toBe(uuid);
  });

  it("rejects ephemeral editor keys", () => {
    expect(isPersistedQuoteLineId("line-0")).toBe(false);
    expect(isPersistedQuoteLineId("k9fz2x1ab")).toBe(false);
    expect(persistedQuoteLineIdFromKey("abc123xyz")).toBeUndefined();
  });
});