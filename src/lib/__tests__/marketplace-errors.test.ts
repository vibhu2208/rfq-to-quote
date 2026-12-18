import { describe, expect, it } from "vitest";
import {
  friendlyMarketplaceSourceError,
  friendlyMarketplaceStoredError,
} from "@/lib/marketplace/errors";

describe("marketplace errors", () => {
  it("KAN-3: friendlyMarketplaceStoredError strips Line prefix + Apify JSON", () => {
    const msg = friendlyMarketplaceStoredError(
      'Line 3: Flipkart: Apify error 402: {"error":"concurrent-runs-limit-exceeded"}'
    );
    expect(msg).toMatch(/^Line 3:/);
    expect(msg).toMatch(/Flipkart/i);
    expect(msg).not.toMatch(/Apify|\{/);
  });

  it("KAN-42: hides Apify concurrent-runs JSON", () => {
    const msg = friendlyMarketplaceSourceError(
      "Flipkart",
      '{"error":"concurrent-runs-limit","message":"too many runs"}'
    );
    expect(msg).toMatch(/Flipkart is busy/i);
    expect(msg).not.toMatch(/concurrent-runs/);
  });
});