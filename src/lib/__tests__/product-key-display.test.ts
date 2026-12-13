import { describe, expect, it } from "vitest";
import {
  formatProductKeyDisplayLabel,
  formatProductKeySlugToken,
} from "@/lib/product-key-display";

describe("formatProductKeySlugToken", () => {
  it("uppercases known acronyms and MP resolutions", () => {
    expect(formatProductKeySlugToken("cctv")).toBe("CCTV");
    expect(formatProductKeySlugToken("2mp")).toBe("2MP");
    expect(formatProductKeySlugToken("5mp")).toBe("5MP");
    expect(formatProductKeySlugToken("cat6")).toBe("CAT6");
    expect(formatProductKeySlugToken("poe")).toBe("PoE");
    expect(formatProductKeySlugToken("dvr")).toBe("DVR");
    expect(formatProductKeySlugToken("hdmi")).toBe("HDMI");
  });

  it("title-cases ordinary words", () => {
    expect(formatProductKeySlugToken("dome")).toBe("Dome");
    expect(formatProductKeySlugToken("viewsonic")).toBe("Viewsonic");
  });
});

describe("formatProductKeyDisplayLabel", () => {
  it("formats cctv-2mp-dome like the RFQ vendors panel", () => {
    expect(formatProductKeyDisplayLabel("cctv-2mp-dome")).toBe("CCTV · 2MP Dome");
  });

  it("prefers taxonomy category when provided", () => {
    expect(
      formatProductKeyDisplayLabel("cctv-2mp-dome", { preferredCategory: "CCTV" })
    ).toBe("CCTV · 2MP Dome");
  });

  it("leaves a single-segment key readable", () => {
    expect(formatProductKeyDisplayLabel("cctv")).toBe("CCTV");
  });

  it("formats printer keys with brand and model tokens", () => {
    expect(formatProductKeyDisplayLabel("printer-hp-m2876nd")).toBe(
      "Printer · HP M2876nd"
    );
  });
});