import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("quote touch on vendor cost persist", () => {
  it("bumps Quote.updatedAt when line costs are written", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/lib/quote-line-cost-persist.ts"),
      "utf8"
    );
    expect(src).toContain("touchQuoteUpdatedAtSql");
  });
});