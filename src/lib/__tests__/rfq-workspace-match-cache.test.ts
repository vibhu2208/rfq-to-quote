import { describe, expect, it } from "vitest";
import type { Product } from "@prisma/client";
import {
  finalizeCatalogMatchPhase,
  retrieveCatalogMatchPhase,
} from "@/lib/hybrid-catalog-match";

const sampleProducts: Product[] = [
  {
    id: "p1",
    code: "P1",
    name: "16 port switch",
    description: "gigabit switch",
    unit: "pcs",
    offerPrice: 100,
    lastPrice: 90,
    basePrice: 80,
    mrp: 120,
    taxRate: 18,
    brand: "Acme",
    category: "NETWORKING",
    subCategory: "",
    modelNo: "",
    partNo: "",
    popularCode: "",
    commCode: "",
    sourceProductId: null,
    active: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    companyId: null,
    masterData: null,
  } as Product,
];

describe("catalog match phases", () => {
  it("reuses weighted retrieval for AI finalize without re-scanning", async () => {
    const input = {
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [
          {
            lineNumber: 1,
            description: "16 port switch",
            quantity: 1,
            unit: "pcs",
          },
        ],
      },
      subject: "Switch quote",
      rawText: "Need 16 port switch",
    };

    const retrieval = retrieveCatalogMatchPhase(sampleProducts, input);
    const weighted = await finalizeCatalogMatchPhase(
      sampleProducts,
      input,
      retrieval,
      { skipAi: true }
    );

    expect(weighted.itemMatches.length).toBeGreaterThan(0);
    expect(weighted.aiEligible).toBeDefined();

    const retrievalAgain = retrieveCatalogMatchPhase(sampleProducts, input);
    expect(retrievalAgain.retrieved).toEqual(retrieval.retrieved);

    const full = await finalizeCatalogMatchPhase(
      sampleProducts,
      input,
      retrieval,
      { skipAi: false }
    );
    expect(full.itemMatches[0]?.lineNumber).toBe(weighted.itemMatches[0]?.lineNumber);
  });
});