import { describe, expect, it } from "vitest";
import type { ProductMatch } from "@/lib/product-match";
import {
  acceptHighConfidenceSelections,
  extractCommercialAsks,
  reconcileSettledLineSelection,
  restoreVisibleLineSelection,
  sortMatchesByScore,
  sortMatchesForWorkspace,
  visibleSuggestions,
  workspaceLineSelectionKind,
  workspaceSelectionCounts,
} from "@/lib/rfq-workspace";

function match(id: string, score: number, name: string, description = ""): ProductMatch {
  return {
    score,
    matchedTokens: ["x"],
    product: {
      id,
      code: id,
      name,
      description,
      unit: "pcs",
      offerPrice: 100,
      lastPrice: null,
      taxRate: 18,
    },
  };
}

describe("reconcileSettledLineSelection", () => {
  it("KAN-64: drops a hidden auto-pick and selects the settled top match", () => {
    const hidden = match("147665", 40, "D-LINK DAP-1360", "wireless access point");
    const settled = match("155134", 55, "Ceiling Wi-Fi 6 access point", "Wi-Fi 6 access point");
    const result = reconcileSettledLineSelection({
      previousSelection: { 1: hidden.product.id },
      previousItems: [{ lineNumber: 1, matches: [hidden] }],
      nextItems: [
        {
          lineNumber: 1,
          requirementText: "ceiling-mount Wi-Fi 6 access point",
          matches: [settled],
        },
      ],
      extraIdsByLine: {},
      touchedLines: [],
    });
    expect(result.lineSelection[1]).toBe("155134");
    expect(result.pinFromPrevious).toHaveLength(0);
  });

  it("pins a product the user chose when re-rank drops it", () => {
    const chosen = match("147665", 40, "D-LINK DAP-1360");
    const other = match("155134", 55, "Other AP");
    const result = reconcileSettledLineSelection({
      previousSelection: { 1: chosen.product.id },
      previousItems: [{ lineNumber: 1, matches: [chosen, other] }],
      nextItems: [
        {
          lineNumber: 1,
          requirementText: "access point",
          matches: [other],
        },
      ],
      extraIdsByLine: {},
      touchedLines: [1],
    });
    expect(result.lineSelection[1]).toBe("147665");
    expect(result.pinFromPrevious[0]?.match.product.id).toBe("147665");
  });
});

describe("restoreVisibleLineSelection", () => {
  it("keeps a confirmed saved id when it is absent from suggestions", () => {
    const saved = match("147665", 40, "D-LINK DAP-1360");
    const visible = match("155134", 60, "16 PORT SWITCH", "16 port gigabit switch");
    const selection = restoreVisibleLineSelection({
      saved: { 1: saved.product.id },
      items: [
        {
          lineNumber: 1,
          requirementText: "16-port switch",
          matches: [visible],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: false,
      confirmedLines: new Set([1]),
    });
    expect(selection[1]).toBe(saved.product.id);
  });

  it("does not keep a saved id that is absent from the settled list", () => {
    const visible = match("155134", 60, "16 PORT SWITCH", "16 port gigabit switch");
    const selection = restoreVisibleLineSelection({
      saved: { 1: "147665" },
      items: [
        {
          lineNumber: 1,
          requirementText: "16-port switch",
          matches: [visible],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: false,
    });
    expect(selection[1]).toBe("155134");
  });
});

describe("restoreVisibleLineSelection", () => {
  it("does not auto-bind a line the user cleared", () => {
    const top = match("151042", 70, "16 PORT SWITCH", "16 port gigabit switch");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "16-port switch",
          matches: [top],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      clearedLines: new Set([1]),
    });
    expect(selection[1]).toBeUndefined();
  });

  it("does not auto-select a catalog match at zero stock", () => {
    const inStock = match("151042", 70, "16 PORT SWITCH IN STOCK", "16 port gigabit switch");
    const zeroStock = match("151041", 72, "APC 1000VA 0 OUT", "APC UPS 1 kVA");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "16-port switch",
          matches: [zeroStock, inStock],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: (id) => (id === "151041" ? 0 : 5),
    });
    expect(selection[1]).toBe("151042");
  });

  it("does not skip a stronger OOS monitor when the stocked alt is outside 3%", () => {
    const zero = match("dell-0", 80, "DELL monitor 0 OUT", "27 inch QHD");
    const stocked = match("dell-ok", 75, "DELL 27 QHD IN", "27 inch QHD");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "27-inch QHD monitor",
          matches: [zero, stocked],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: (id) => (id === "dell-0" ? 0 : 6),
    });
    expect(selection[1]).toBeUndefined();
  });

  it("auto-selects a stocked near-tie instead of a zero-stock leader", () => {
    const zero = match("dell-0", 100, "DELL monitor 0 OUT", "27 inch QHD");
    const stocked = match("dell-ok", 99, "DELL 27 QHD IN", "27 inch QHD");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "27-inch QHD monitor",
          matches: [zero, stocked],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: (id) => (id === "dell-0" ? 0 : 6),
    });
    expect(selection[1]).toBe("dell-ok");
  });

  it("auto-selects from score when stock is still loading (unknown)", () => {
    const only = match("x", 80, "HDMI CABLE 3M", "HDMI cable 3 meter");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "HDMI cable 3m",
          matches: [only],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: () => undefined,
    });
    expect(selection[1]).toBe("x");
  });

  it("leaves the line unselected when every candidate is out of stock", () => {
    const a = match("a", 90, "HDMI 0 OUT", "HDMI 3m");
    const b = match("b", 85, "HDMI spare 0", "HDMI");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "HDMI cable 3m",
          matches: [a, b],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: () => 0,
    });
    expect(selection[1]).toBeUndefined();
  });

  it("does not auto-select a spec-mismatched top match", () => {
    const mismatch = match("151454", 90, "151454 HDMI CABLE 5METER", "HDMI cable 5 meter");
    const selection = restoreVisibleLineSelection({
      saved: {},
      items: [
        {
          lineNumber: 1,
          requirementText: "QA test HDMI cable 3m",
          matches: [mismatch],
        },
      ],
      extraIdsByLine: {},
      autoWhenEmpty: true,
    });
    expect(selection[1]).toBeUndefined();
  });

  it("keeps suggested picks with mixed saved + suggested when stock resolves to zero", () => {
    const hdmi = match("151455", 99, "HDMI CABLE 3M", "HDMI cable 3 meter");
    const switch16 = match("151900", 88, "16 PORT SWITCH", "16 port gigabit switch");
    const keyboard = match("151794", 120, "USB KEYBOARD", "USB keyboard");
    const items = [
      {
        lineNumber: 1,
        requirementText: "HDMI cable 3m",
        matches: [hdmi],
      },
      {
        lineNumber: 2,
        requirementText: "16-port switch",
        matches: [switch16],
      },
      {
        lineNumber: 3,
        requirementText: "USB keyboard",
        matches: [keyboard],
      },
    ];
    const initial = restoreVisibleLineSelection({
      saved: { 3: "151794" },
      items,
      extraIdsByLine: {},
      autoWhenEmpty: true,
      confirmedLines: new Set([3]),
      stockLookup: () => undefined,
    });
    expect(initial[3]).toBe("151794");
    expect(initial[1]).toBe("151455");
    expect(initial[2]).toBe("151900");

    const afterStock = restoreVisibleLineSelection({
      saved: initial,
      items,
      extraIdsByLine: {},
      autoWhenEmpty: true,
      confirmedLines: new Set([3]),
      stockLookup: () => 0,
    });
    expect(afterStock).toEqual(initial);
    expect(
      workspaceSelectionCounts({
        items,
        lineSelection: afterStock,
        selectionSource: { 1: "auto", 2: "auto", 3: "manual" },
      })
    ).toEqual({ saved: 1, suggested: 2, unmapped: 0 });
  });

  it("keeps suggested picks when stock loads as zero after initial render", () => {
    const hdmi = match("151455", 99, "HDMI CABLE 3M", "HDMI cable 3 meter");
    const switch16 = match("151900", 88, "16 PORT SWITCH", "16 port gigabit switch");
    const items = [
      {
        lineNumber: 1,
        requirementText: "HDMI cable 3m",
        matches: [hdmi],
      },
      {
        lineNumber: 2,
        requirementText: "16-port switch",
        matches: [switch16],
      },
    ];
    const initial = restoreVisibleLineSelection({
      saved: {},
      items,
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: () => undefined,
    });
    expect(initial).toEqual({ 1: "151455", 2: "151900" });

    const afterStock = restoreVisibleLineSelection({
      saved: initial,
      items,
      extraIdsByLine: {},
      autoWhenEmpty: true,
      stockLookup: () => 0,
    });
    expect(afterStock).toEqual({ 1: "151455", 2: "151900" });

    expect(
      workspaceSelectionCounts({
        items,
        lineSelection: afterStock,
        selectionSource: { 1: "auto", 2: "auto" },
      })
    ).toEqual({ saved: 0, suggested: 2, unmapped: 0 });
  });
});

describe("sortMatchesForWorkspace", () => {
  it("KAN-223: ranks spec-aligned 24-inch monitors above higher-scoring size mismatches (L-2026-00014)", () => {
    const line = "24-inch Full HD IPS monitor (HDMI + DisplayPort)";
    const dell24 = match(
      "147677",
      87,
      "DELL 24 INCH MONITOR",
      "LCD monitor HDMI DisplayPort"
    );
    const lg24 = match(
      "148934",
      87,
      "LG 24INCH LCD MONITOR",
      "LCD HDMI DisplayPort"
    );
    const wrong20 = match(
      "155140",
      129,
      "LED DELL COMMERCIAL/Sandalone Monitor/ 20TN HD+100HZ",
      "TN monitor HDMI DisplayPort"
    );
    const wrong22 = match(
      "155139",
      119,
      "LED DELL COMMERCIAL/Sandalone Monitor/ 22 VA FHD 100HZ",
      "IPS monitor HDMI DisplayPort"
    );
    const ordered = sortMatchesForWorkspace(
      [dell24, wrong20, wrong22, lg24],
      line
    );
    expect(ordered.map((m) => m.product.code)).toEqual([
      "147677",
      "148934",
      "155140",
      "155139",
    ]);
  });
});

describe("sortMatchesByScore stock near-tie", () => {
  it("does not prefer in-stock when relevance gap exceeds 3%", () => {
    const out = match("pvc", 100, "PVC BOX");
    const bulk = match("bulk", 80, "CABLE CAT6 BOX");
    const ordered = sortMatchesByScore([bulk, out], (id) =>
      id === "bulk" ? 10 : 0
    );
    expect(ordered[0]?.product.id).toBe("pvc");
  });

  it("prefers in-stock only within 3% score band", () => {
    const a = match("a", 100, "A");
    const b = match("b", 99, "B");
    const ordered = sortMatchesByScore([a, b], (id) => (id === "b" ? 5 : 0));
    expect(ordered[0]?.product.id).toBe("b");
  });

  it("breaks score ties by product code", () => {
    const a = match("200", 50, "Z product");
    const b = match("100", 50, "A product");
    a.product.code = "200";
    b.product.code = "100";
    const ordered = sortMatchesByScore([a, b]);
    expect(ordered[0]?.product.code).toBe("100");
  });
});

describe("acceptHighConfidenceSelections", () => {
  it("KAN-58: accepts a strong compatible match and skips a spec mismatch", () => {
    const strong = match("151041", 70, "16 PORT SWITCH", "16 port gigabit switch");
    const mismatch = match("MON-32-4K", 80, "32 inch 4K Monitor", "32 inch 4K UHD monitor");
    const weak = match("maybe", 20, "16 port something", "16 port");
    const { acceptedLines, next } = acceptHighConfidenceSelections(
      [
        {
          lineNumber: 1,
          requirementText: "16-port switch",
          matches: [strong],
        },
        {
          lineNumber: 2,
          requirementText: "24-inch FHD monitor",
          matches: [mismatch],
        },
        {
          lineNumber: 3,
          requirementText: "odd cable",
          matches: [weak],
        },
      ],
      {}
    );
    expect(acceptedLines).toEqual([1]);
    expect(next[1]).toBe("151041");
    expect(next[2]).toBeUndefined();
    expect(next[3]).toBeUndefined();
  });
});

describe("visibleSuggestions", () => {
  it("keeps score order and still shows a selected item below the top scores", () => {
    const matches = [
      match("a", 112, "A"),
      match("b", 104, "B"),
      match("c", 94, "C"),
      match("d", 80, "D"),
      match("e", 47, "E"),
    ];
    const visible = visibleSuggestions(matches, "e", 4);
    expect(visible.map((row) => row.product.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("workspaceSelectionCounts", () => {
  it("treats a strong unbound top match as suggested, not unmapped", () => {
    const hdmi = match("151455", 99, "HDMI CABLE 3M", "HDMI cable 3 meter");
    const counts = workspaceSelectionCounts({
      items: [
        {
          lineNumber: 36,
          requirementText: "HDMI cable 3m",
          matches: [hdmi],
        },
      ],
      lineSelection: {},
      selectionSource: {},
    });
    expect(counts).toEqual({ saved: 0, suggested: 1, unmapped: 0 });
    expect(
      workspaceLineSelectionKind({
        lineNumber: 36,
        requirementText: "HDMI cable 3m",
        matches: [hdmi],
        lineSelection: {},
        selectionSource: {},
      })
    ).toBe("suggested");
  });
});

describe("extractCommercialAsks", () => {
  it("keeps delivery, warranty, and GST lines from the source email", () => {
    const asks = extractCommercialAsks(
      "Please quote 10 monitors.\nDelivery to Pune within 2 weeks.\nWarranty: 3 years onsite.\nGST extra as applicable.\nThanks"
    );
    expect(asks.some((line) => /delivery/i.test(line))).toBe(true);
    expect(asks.some((line) => /warranty/i.test(line))).toBe(true);
    expect(asks.some((line) => /gst/i.test(line))).toBe(true);
  });
});
