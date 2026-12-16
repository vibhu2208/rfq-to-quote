import { describe, expect, it } from "vitest";
import {
  partialConvertLinesFromStoredSelections,
  tryConvertLinesFromStoredSelections,
} from "@/lib/convert-quote-stored-lines";

const specs = {
  items: [
    {
      lineNumber: 1,
      description: "8CH DVR",
      quantity: 2,
      unit: "nos",
    },
    {
      lineNumber: 2,
      description: "2MP camera",
      quantity: 4,
      unit: "nos",
    },
  ],
};

describe("convert lines from stored productSelections", () => {
  it("skips hybrid match when every line has a saved product id", () => {
    const lines = tryConvertLinesFromStoredSelections({
      parsedSpecs: specs,
      rawText: "",
      productSelections: {
        lineSelection: { "1": "dvr-8", "2": "cam-2mp" },
        selectionSource: { "1": "auto", "2": "manual" },
        lineVendorSelection: {},
        selectedIds: ["dvr-8", "cam-2mp"],
        extras: [],
        addedLines: [],
      },
    });
    expect(lines).toEqual([
      {
        productId: "dvr-8",
        rfqLineId: 1,
        qty: 2,
        aliasName: "8CH DVR",
        unit: "nos",
        unitPrice: undefined,
      },
      {
        productId: "cam-2mp",
        rfqLineId: 2,
        qty: 4,
        aliasName: "2MP camera",
        unit: "nos",
        unitPrice: undefined,
      },
    ]);
  });

  it("returns null when any line still needs auto-bind", () => {
    const lines = tryConvertLinesFromStoredSelections({
      parsedSpecs: specs,
      rawText: "",
      productSelections: {
        lineSelection: { "1": "dvr-8" },
        selectionSource: { "1": "auto" },
        lineVendorSelection: {},
        selectedIds: ["dvr-8"],
        extras: [],
        addedLines: [],
      },
    });
    expect(lines).toBeNull();
  });

  it("drops incompatible auto picks (MON-24-FHD vs HDMI+DisplayPort) and forces rematch", () => {
    const monitorSpecs = {
      items: [
        {
          description: '24-inch Full HD IPS monitor (HDMI + DisplayPort)',
          quantity: 15,
          unit: "pcs",
        },
      ],
    };
    const productsById = new Map([
      [
        "mon-fhd",
        {
          name: "24 inch Full HD Monitor",
          description: "24 inch IPS FHD monitor, HDMI + VGA, 75Hz",
        },
      ],
    ]);
    const lines = tryConvertLinesFromStoredSelections(
      {
        parsedSpecs: monitorSpecs,
        rawText: "",
        productSelections: {
          lineSelection: { "1": "mon-fhd" },
          selectionSource: { "1": "auto" },
          lineVendorSelection: {},
          selectedIds: ["mon-fhd"],
          extras: [],
          addedLines: [],
        },
      },
      { productsById }
    );
    expect(lines).toBeNull();
  });

  it("keeps compatible auto monitor pick when specs align", () => {
    const monitorSpecs = {
      items: [
        {
          description: '24-inch Full HD IPS monitor (HDMI + DisplayPort)',
          quantity: 15,
          unit: "pcs",
        },
      ],
    };
    const productsById = new Map([
      [
        "mon-dp",
        {
          name: "24 inch FHD IPS Monitor HDMI DisplayPort",
          description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
        },
      ],
    ]);
    const lines = tryConvertLinesFromStoredSelections(
      {
        parsedSpecs: monitorSpecs,
        rawText: "",
        productSelections: {
          lineSelection: { "1": "mon-dp" },
          selectionSource: { "1": "auto" },
          lineVendorSelection: {},
          selectedIds: ["mon-dp"],
          extras: [],
          addedLines: [],
        },
      },
      { productsById }
    );
    expect(lines?.[0]?.productId).toBe("mon-dp");
  });

  it("partial reuse lists only missing line ids", () => {
    const partial = partialConvertLinesFromStoredSelections({
      parsedSpecs: specs,
      rawText: "",
      productSelections: {
        lineSelection: { "1": "dvr-8" },
        selectionSource: { "1": "auto" },
        lineVendorSelection: {},
        selectedIds: ["dvr-8"],
        extras: [],
        addedLines: [],
      },
    });
    expect(partial?.missingLineIds).toEqual([2]);
    expect(partial?.lines).toHaveLength(1);
    expect(partial?.lines[0].productId).toBe("dvr-8");
  });
});