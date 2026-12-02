import { describe, expect, it } from "vitest";
import {
  buildConvertSuggestionSnapshot,
  convertSuggestionSnapshotIsCurrent,
  tryConvertLinesFromSuggestionSnapshot,
} from "@/lib/convert-quote-suggestion-snapshot";
import { activeCatalogFingerprint } from "@/lib/active-catalog";
import { CATALOG_MATCH_LOGIC_VERSION } from "@/lib/rfq-workspace-match-cache";
import { rfqRequirementsFingerprint } from "@/lib/rfq-items";

describe("convert suggestion snapshot", () => {
  const updatedAt = new Date("2026-12-02T10:00:00.000Z");

  it("round-trips valid snapshot lines for drawer convert", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      {
        productId: "p-4500",
        rfqLineId: 1,
        qty: 1,
        unitPrice: 4500,
        aliasName: "DVR",
        unit: "nos",
      },
      {
        productId: "p-1100",
        rfqLineId: 2,
        qty: 2,
        unitPrice: 1100,
      },
    ]);
    expect(snapshot.logicVersion).toBe(CATALOG_MATCH_LOGIC_VERSION);
    expect(snapshot.catalogFingerprint).toBe(activeCatalogFingerprint());

    const parsedSpecs = {
      items: [
        { lineNumber: 1, description: "DVR", quantity: 1, unit: "nos" },
        { lineNumber: 2, description: "Camera line", quantity: 2, unit: "pcs" },
      ],
    };
    const lines = tryConvertLinesFromSuggestionSnapshot({
      updatedAt,
      parsedSpecs,
      rawText: "",
      convertSuggestionSnapshot: snapshot,
    });
    expect(lines).toEqual([
      {
        productId: "p-4500",
        rfqLineId: 1,
        qty: 1,
        unitPrice: 4500,
        costPrice: undefined,
        aliasName: "DVR",
        unit: "nos",
      },
      {
        productId: "p-1100",
        rfqLineId: 2,
        qty: 2,
        unitPrice: 1100,
        costPrice: undefined,
        aliasName: undefined,
        unit: undefined,
      },
    ]);
  });

  it("accepts legacy v1 snapshot with only lines (no metadata)", () => {
    const legacy = {
      v: 1,
      lines: [
        {
          qty: 1,
          unit: "pcs",
          aliasName: "8CH HD DVR",
          productId: "cmvtojoa80025m3igdjoffh1q",
          rfqLineId: 1,
          unitPrice: 4500,
        },
        {
          qty: 2,
          unit: "pcs",
          aliasName: "2MP Dome Camera",
          productId: "cam-2mp",
          rfqLineId: 2,
          unitPrice: 1100,
        },
      ],
    };
    const parsedSpecs = {
      items: [
        { lineNumber: 1, description: "8CH HD DVR", quantity: 1, unit: "pcs" },
        { lineNumber: 2, description: "2MP Dome Camera", quantity: 2, unit: "pcs" },
      ],
    };
    const lines = tryConvertLinesFromSuggestionSnapshot({
      updatedAt,
      parsedSpecs,
      rawText: "",
      convertSuggestionSnapshot: legacy,
    });
    expect(lines).toEqual([
      expect.objectContaining({
        rfqLineId: 1,
        productId: "cmvtojoa80025m3igdjoffh1q",
        unitPrice: 4500,
      }),
      expect.objectContaining({
        rfqLineId: 2,
        productId: "cam-2mp",
        qty: 2,
        unitPrice: 1100,
      }),
    ]);
  });

  it("detects a current snapshot for skip-write on cache-hit /matches", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      { productId: "p-1", rfqLineId: 1, qty: 1, unitPrice: 10 },
    ]);
    const parsedSpecs = {
      items: [{ lineNumber: 1, description: "item", quantity: 1, unit: "pcs" }],
    };
    expect(
      convertSuggestionSnapshotIsCurrent({
        updatedAt,
        parsedSpecs,
        rawText: "",
        convertSuggestionSnapshot: {
          ...snapshot,
          requirementsFingerprint: rfqRequirementsFingerprint({ parsedSpecs, rawText: "" }),
        },
      })
    ).toBe(true);
    expect(
      convertSuggestionSnapshotIsCurrent({
        updatedAt,
        convertSuggestionSnapshot: null,
      })
    ).toBe(false);
  });

  it("keeps snapshot current when rfq updatedAt changes but requirements are unchanged", () => {
    const parsedSpecs = {
      items: [{ lineNumber: 1, description: "DVR", quantity: 1, unit: "nos" }],
    };
    const snapshot = buildConvertSuggestionSnapshot(
      updatedAt,
      [
        {
          productId: "p-1",
          rfqLineId: 1,
          qty: 1,
          unitPrice: 10,
          aliasName: "DVR",
          unit: "nos",
        },
      ],
    );
    const fingerprint = rfqRequirementsFingerprint({ parsedSpecs, rawText: "" });
    expect(
      tryConvertLinesFromSuggestionSnapshot({
        updatedAt: new Date("2026-12-02T11:00:00.000Z"),
        parsedSpecs,
        rawText: "",
        convertSuggestionSnapshot: {
          ...snapshot,
          requirementsFingerprint: fingerprint,
        },
      })
    ).not.toBeNull();
  });

  it("rejects snapshot when requirement lines change", () => {
    const parsedSpecs = {
      items: [{ lineNumber: 1, description: "DVR", quantity: 1, unit: "nos" }],
    };
    const snapshot = buildConvertSuggestionSnapshot(
      updatedAt,
      [
        {
          productId: "p-1",
          rfqLineId: 1,
          qty: 1,
          unitPrice: 10,
          aliasName: "DVR",
          unit: "nos",
        },
      ],
      {
        requirementsFingerprint: rfqRequirementsFingerprint({
          parsedSpecs,
          rawText: "",
        }),
      }
    );
    expect(
      tryConvertLinesFromSuggestionSnapshot({
        updatedAt,
        parsedSpecs: {
          items: [{ lineNumber: 1, description: "NVR", quantity: 1, unit: "nos" }],
        },
        rawText: "",
        convertSuggestionSnapshot: snapshot,
      })
    ).toBeNull();
  });
});