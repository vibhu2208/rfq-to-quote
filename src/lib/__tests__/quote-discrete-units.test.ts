import { describe, expect, it } from "vitest";
import {
  collectFractionalDiscreteLines,
  hasFractionalDiscreteQuantity,
  isDiscreteUnit,
} from "@/lib/quote-discrete-units";
import { collectReadinessGaps } from "@/lib/quote-readiness";

describe("discrete unit quantity helpers", () => {
  it("detects fractional quantities on count units", () => {
    expect(isDiscreteUnit("PCS")).toBe(true);
    expect(isDiscreteUnit("kg")).toBe(false);
    expect(hasFractionalDiscreteQuantity(1.5, "pcs")).toBe(true);
    expect(hasFractionalDiscreteQuantity(1.5, "m")).toBe(false);
    expect(hasFractionalDiscreteQuantity(2, "nos")).toBe(false);
  });

  it("surfaces readiness warnings with line detail", () => {
    const gaps = collectReadinessGaps({
      buyerCompany: "Acme",
      buyerAddress: "1 Road",
      buyerState: "UP",
      lines: [
        {
          name: "UPS",
          unitPrice: 100,
          hsnCode: "8504",
          qty: 1,
          unit: "pcs",
        },
        {
          name: "Monitor arm",
          unitPrice: 50,
          hsnCode: "8471",
          qty: 1.5,
          unit: "PCS",
        },
      ],
    });
    const fractional = gaps.filter((g) => g.id.startsWith("fractional-discrete-qty"));
    expect(fractional).toHaveLength(1);
    expect(fractional[0].message).toBe(
      "Line 2: Monitor arm has fractional quantity 1.5 PCS on a count unit"
    );
    expect(fractional[0].lineIndex).toBe(1);
  });

  it("collects affected lines for messaging", () => {
    const rows = collectFractionalDiscreteLines([
      { name: "Cable", qty: 2.5, unit: "m" },
      { name: "Mouse", qty: 1.5, unit: "ea" },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].lineLabel).toBe("Mouse");
  });
});