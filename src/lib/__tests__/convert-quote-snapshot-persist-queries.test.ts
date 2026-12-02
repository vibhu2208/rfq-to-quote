import { beforeEach, describe, expect, it, vi } from "vitest";
import { activeCatalogFingerprint } from "@/lib/active-catalog";

const executeRaw = vi.hoisted(() => vi.fn(async () => 1));

vi.mock("@/lib/prisma", () => ({
  prisma: { $executeRaw: (...args: unknown[]) => executeRaw(...args) },
}));

import {
  buildConvertSuggestionSnapshot,
  getSnapshotPersistQueryCountForTests,
  persistRfqConvertSuggestionSnapshot,
  persistRfqConvertSuggestionSnapshotIfNeeded,
  resetSnapshotPersistQueryCountForTests,
} from "@/lib/convert-quote-suggestion-snapshot";

describe("convert snapshot persist SQL round trips", () => {
  const updatedAt = new Date("2026-12-02T10:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
    resetSnapshotPersistQueryCountForTests();
  });

  it("skips write with zero queries when in-memory snapshot is current", async () => {
    const parsedSpecs = {
      items: [{ lineNumber: 1, description: "item", quantity: 1, unit: "pcs" }],
    };
    const fingerprint = (await import("@/lib/rfq-items")).rfqRequirementsFingerprint({
      parsedSpecs,
      rawText: "",
    });
    const snapshot = buildConvertSuggestionSnapshot(
      updatedAt,
      [{ productId: "p-1", rfqLineId: 1, qty: 1, unitPrice: 10 }],
      { requirementsFingerprint: fingerprint }
    );
    await persistRfqConvertSuggestionSnapshotIfNeeded(
      "rfq-1",
      { updatedAt, parsedSpecs, rawText: "", convertSuggestionSnapshot: snapshot },
      [{ productId: "p-1", rfqLineId: 1, qty: 1, unitPrice: 10 }]
    );
    expect(executeRaw).not.toHaveBeenCalled();
    expect(getSnapshotPersistQueryCountForTests()).toBe(0);
  });

  it("issues exactly one UPDATE when persisting a new snapshot", async () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      { productId: "p-1", rfqLineId: 1, qty: 1, unitPrice: 10 },
    ]);
    expect(snapshot.catalogFingerprint).toBe(activeCatalogFingerprint());
    await persistRfqConvertSuggestionSnapshot("rfq-1", snapshot);
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(getSnapshotPersistQueryCountForTests()).toBe(1);
  });
});