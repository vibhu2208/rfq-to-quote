import { describe, expect, it } from "vitest";
import { parseRfqHeuristic } from "@/lib/heuristic-parse-rfq";
import { extractRfqItems } from "@/lib/rfq-items";

const SAMPLE = `Please quote:
• 16-port switch – 3 nos
• CAT6 patch cord 1 m – 50 pcs
• 24-port patch panel – 2 nos
• UPS – 5 nos
• 24" monitor – 15 nos
• 27" monitor – 4 nos`;

describe("parseRfqHeuristic", () => {
  it("extracts every bullet line with quantities", () => {
    const parsed = parseRfqHeuristic(SAMPLE, "Networking RFQ");
    expect(parsed.items.length).toBe(6);
    expect(parsed.items.find((i) => /switch/i.test(i.description || ""))?.quantity).toBe(3);
    expect(parsed.items.find((i) => /patch cord/i.test(i.description || ""))?.quantity).toBe(
      50
    );
  });

  it("parses comma-separated six-item enquiries", () => {
    const parsed = parseRfqHeuristic(
      `Please quote for: 16-port switch ×3, CAT6 patch cord 1 m ×50, 24-port patch panel ×2, UPS ×5, 24" monitor – 15 nos, 27" monitor – 4 nos`,
      "Networking RFQ"
    );
    expect(parsed.items.length).toBe(6);
  });

  it("KAN-140: heuristic parse keeps six semicolon lines with exact quantities", () => {
    const text =
      "16-port switch x3; CAT6 patch cord 1 m x50; 24-port patch panel x2; 1000 VA / 1 kVA UPS x5; 24-inch FHD IPS monitor, qty 15; 27-inch QHD monitor x4";
    const parsed = parseRfqHeuristic(text, "Networking RFQ");
    expect(parsed.items.length).toBe(6);
    expect(parsed.items.map((row) => row.quantity)).toEqual([3, 50, 2, 5, 15, 4]);
  });

  it("KAN-243: summary and items align with extractRfqItems (standalone Qty line)", () => {
    const text =
      "2MP Dome Camera x 2\n8CH HD DVR x 1\nCAT6 cable 305m box x 1\nQty: 2";
    const parsed = parseRfqHeuristic(text);
    const extracted = extractRfqItems(
      {
        description: parsed.specs.description,
        quantity: parsed.specs.quantity,
        unit: parsed.specs.unit,
        brand: parsed.specs.brand,
        items: parsed.items,
      },
      text
    );
    expect(extracted).toHaveLength(3);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.summary).toBe(
      "Heuristic parse found 3 lines from the message text."
    );
  });

  it("KAN-243: drops stale Qty-only rows before building summary", () => {
    const text =
      "2MP Dome Camera x 2\n8CH HD DVR x 1\nCAT6 cable 305m box x 1\nQty: 2";
    const parsed = parseRfqHeuristic(text);
    expect(parsed.items.some((row) => /^qty$/i.test(row.description || ""))).toBe(
      false
    );
  });

  it("parses × counts and qty suffixes in plain lines", () => {
    const parsed = parseRfqHeuristic(
      `Requirements:\n24-port switch ×3\nCAT6 patch cord 1 m ×50\n- UPS 5 nos\nqty: 2 patch panels`,
      "Networking"
    );
    expect(parsed.items.length).toBeGreaterThanOrEqual(4);
    expect(parsed.items.find((i) => /switch/i.test(i.description || ""))?.quantity).toBe(3);
    expect(parsed.items.find((i) => /patch cord/i.test(i.description || ""))?.quantity).toBe(50);
  });
});