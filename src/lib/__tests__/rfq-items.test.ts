import { describe, expect, it } from "vitest";
import {
  correctItemQuantityUnit,
  extractRequirementsFromText,
  extractRfqItems,
  looksLikeMergedSummary,
  parseQuantityFromDescription,
  resolveParsedItems,
  finalizeParsedItemsForRfq,
  stripQuoteIntroFromDescription,
} from "@/lib/rfq-items";

const SAMPLE_EMAIL = `Greetings from Vaibhav Kaushik.

We currently have an IT hardware requirement and would like to invite you to share your best quotation for the following products:

• CCTV / IP Cameras – 10 Units
• Desktop PCs – 20 Units
• Business Laptops – 10 Units
• Monitors – 20 Units
• Network Switches – 5 Units
• Wi-Fi Routers / Access Points – 10 Units
• Printers – 5 Units
• UPS Systems – 20 Units`;

describe("parseQuantityFromDescription", () => {
  it("reads qty from free text such as HDMI cable 3m x 5", () => {
    expect(parseQuantityFromDescription("QA test HDMI cable 3m x 5")).toMatchObject({
      description: "QA test HDMI cable 3m",
      quantity: 5,
      unit: "pcs",
    });
  });
});

describe("extractRequirementsFromText", () => {
  it("parses bulleted product lists with quantities from email RFQs", () => {
    const items = extractRequirementsFromText(SAMPLE_EMAIL);

    expect(items).toHaveLength(8);
    expect(items[0]).toMatchObject({
      lineNumber: 1,
      description: "CCTV / IP Cameras",
      quantity: 10,
      unit: "pcs",
    });
    expect(items[1]).toMatchObject({ description: "Desktop PCs", quantity: 20 });
    expect(items[2]).toMatchObject({ description: "Business Laptops", quantity: 10 });
    expect(items[3]).toMatchObject({ description: "Monitors", quantity: 20 });
    expect(items[4]).toMatchObject({ description: "Network Switches", quantity: 5 });
    expect(items[5]).toMatchObject({
      description: "Wi-Fi Routers / Access Points",
      quantity: 10,
    });
    expect(items[6]).toMatchObject({ description: "Printers", quantity: 5 });
    expect(items[7]).toMatchObject({ description: "UPS Systems", quantity: 20 });
  });

  it("KAN-140: parses the live six-line semicolon enquiry verbatim", () => {
    const text =
      "16-port switch x3; CAT6 patch cord 1 m x50; 24-port patch panel x2; 1000 VA / 1 kVA UPS x 5; 24-inch FHD IPS monitor, qty 15; 27-inch QHD monitor x 4";
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(6);
    expect(items.map((row) => row.quantity)).toEqual([3, 50, 2, 5, 15, 4]);
    expect(items[0].description).toMatch(/16-port switch/i);
    expect(items[3].description).toMatch(/UPS/i);
    expect(items[4].description).toMatch(/24-inch FHD IPS monitor/i);
    expect(items[5].description).toMatch(/27-inch QHD monitor/i);
  });

  it("parses comma- and semicolon-separated requirement lists", () => {
    const text =
      '16-port switch ×3, CAT6 patch cord 1 m ×50; 24-port patch panel ×2, UPS ×5, 24" monitor ×15, 27" monitor ×4';
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(6);
    expect(items[0].description).toMatch(/switch/i);
    expect(items[5].quantity).toBe(4);
  });

  it("KAN-140: parses live Mathura enquiry with commercial tail and quote prefix", () => {
    const text =
      "Please quote: 16-port unmanaged switch x 3; CAT6 patch cord 1 m x 50; 24-port CAT6 patch panel (D-Link) x 2; 1000 VA / 1 kVA UPS x 5; 24-inch FHD IPS monitor with HDMI and DisplayPort, qty 15; 27-inch QHD monitor x 4. Prices inclusive of GST, delivery within 7 days to Mathura, 3 year warranty.";
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(6);
    expect(items[0]).toMatchObject({
      description: "16-port unmanaged switch",
      quantity: 3,
    });
    expect(items[1]).toMatchObject({
      description: "CAT6 patch cord 1 m",
      quantity: 50,
    });
    expect(items[2]).toMatchObject({
      description: "24-port CAT6 patch panel (D-Link)",
      quantity: 2,
    });
    expect(items[3]).toMatchObject({
      description: "1000 VA / 1 kVA UPS",
      quantity: 5,
    });
    expect(items[4]).toMatchObject({
      description: "24-inch FHD IPS monitor with HDMI and DisplayPort",
      quantity: 15,
    });
    expect(items[5]).toMatchObject({
      description: "27-inch QHD monitor",
      quantity: 4,
    });
  });

  it("parses RJ-45 Connector x1 box", () => {
    const text =
      "16-port switch x3; CAT6 patch cord 1 m x50; RJ-45 Connector x1 box; 24-inch monitor x 2; UPS x 5; wireless mouse x 4";
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(6);
    expect(items[2]).toMatchObject({
      description: "RJ-45 Connector",
      quantity: 1,
      unit: "box",
    });
  });

  it("splits semicolon items when the trailing segment has no explicit qty", () => {
    const text =
      "1000 VA / 1 kVA UPS x 5; 24-inch FHD IPS monitor with HDMI and DisplayPort";
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      description: "1000 VA / 1 kVA UPS",
      quantity: 5,
    });
    expect(items[1]).toMatchObject({
      description: "24-inch FHD IPS monitor with HDMI and DisplayPort",
      quantity: 1,
      unit: "pcs",
    });
  });

  it("handles hyphen bullets and numbered lists", () => {
    const text = `- Cat6 Cable – 50 pcs
2. Dell Laptop – 3 units`;

    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(2);
    expect(items[0].description).toBe("Cat6 Cable");
    expect(items[1].description).toBe("Dell Laptop");
  });

  it("Round 149: ignores standalone Qty / Quantity lines without a product", () => {
    const text = "2MP Dome Camera x 2\n8CH HD DVR x 1\nQty: 2";
    const items = extractRequirementsFromText(text);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      description: "2MP Dome Camera",
      quantity: 2,
    });
    expect(items[1]).toMatchObject({
      description: "8CH HD DVR",
      quantity: 1,
    });
    expect(items.some((row) => /^qty$/i.test(row.description))).toBe(false);
  });
});

describe("correctItemQuantityUnit", () => {
  it("treats Cat6 patch cable length as a spec, not the quantity unit", () => {
    expect(
      correctItemQuantityUnit("Cat6 patch cable 2 m", 40, "meters")
    ).toEqual({ quantity: 40, unit: "pcs" });
    expect(
      correctItemQuantityUnit("Cat6 patch cable 2 m x40", 40, "m")
    ).toEqual({ quantity: 40, unit: "pcs" });
  });

  it("keeps meters when buying continuous cable length", () => {
    expect(
      correctItemQuantityUnit("50 meters of Cat6 cable", 50, "meters")
    ).toEqual({ quantity: 50, unit: "meters" });
  });
});

describe("stripQuoteIntroFromDescription", () => {
  it("removes please-quote prefixes", () => {
    expect(stripQuoteIntroFromDescription("Please quote: 16-port switch")).toBe(
      "16-port switch"
    );
  });

  it("removes Need: and similar RFQ intros", () => {
    expect(stripQuoteIntroFromDescription("Need: HDMI cable 3m")).toBe("HDMI cable 3m");
    expect(stripQuoteIntroFromDescription("Requirement - Cat6 patch cord 2 m")).toBe(
      "Cat6 patch cord 2 m"
    );
  });
});

describe("extractRequirementsFromText — Need prefix", () => {
  it("parses composite Need: line into clean product descriptions", () => {
    const raw =
      "Need: HDMI cable 3m x 5; Cat6 patch cord 2 m x 10; wireless mouse x 4";
    const items = extractRequirementsFromText(raw);
    expect(items[0].description).toBe("HDMI cable 3m");
    expect(items[0].quantity).toBe(5);
    expect(items[1].description).toBe("Cat6 patch cord 2 m");
    expect(items[2].description).toBe("wireless mouse");
  });
});

describe("finalizeParsedItemsForRfq", () => {
  it("prefers six text lines over five AI lines with quote prefix", () => {
    const text =
      "Please quote: 16-port unmanaged switch x 3; CAT6 patch cord 1 m x 50; 24-port CAT6 patch panel (D-Link) x 2; 1000 VA / 1 kVA UPS x 5; 24-inch FHD IPS monitor with HDMI and DisplayPort, qty 15; 27-inch QHD monitor x 4.";
    const items = finalizeParsedItemsForRfq(
      [
        {
          description: "Please quote: 16-port unmanaged switch",
          quantity: 3,
          unit: "pcs",
        },
        { description: "CAT6 patch cord 1 m", quantity: 50, unit: "pcs" },
        { description: "24-port CAT6 patch panel (D-Link)", quantity: 2, unit: "pcs" },
        { description: "1000 VA / 1 kVA UPS", quantity: 5, unit: "pcs" },
        {
          description: "24-inch FHD IPS monitor with HDMI and DisplayPort",
          quantity: 15,
          unit: "pcs",
        },
      ],
      text
    );
    expect(items).toHaveLength(6);
    expect(items[0].description).toBe("16-port unmanaged switch");
  });
});

describe("resolveParsedItems", () => {
  it("corrects AI meters unit on patch cables when keeping AI items", () => {
    const items = resolveParsedItems(
      [
        {
          description: "Cat6 patch cable 2 m",
          quantity: 40,
          unit: "meters",
          category: "CABLE",
        },
        {
          description: "24-inch FHD IPS monitor HDMI+DisplayPort",
          quantity: 15,
          unit: "pcs",
          category: "TFT",
        },
      ],
      "Please quote Cat6 patch cable 2 m x40 and 24-inch FHD IPS monitor HDMI+DisplayPort x15"
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      description: "Cat6 patch cable 2 m",
      quantity: 40,
      unit: "pcs",
    });
    expect(items[1].quantity).toBe(15);
  });

  it("prefers text parser when AI merged many products into one summary", () => {
    const merged = resolveParsedItems(
      [
        {
          description:
            "IT hardware requirement including CCTV cameras, desktop PCs, laptops, monitors, network switches, Wi-Fi routers, printers, and UPS systems.",
          quantity: 1,
          unit: "pcs",
        },
      ],
      SAMPLE_EMAIL
    );

    expect(merged).toHaveLength(8);
    expect(merged[0].description).toBe("CCTV / IP Cameras");
    expect(merged[0].quantity).toBe(10);
    expect(merged[7].description).toBe("UPS Systems");
    expect(merged[7].quantity).toBe(20);
  });

  it("keeps multiple AI items when text has no structured list", () => {
    const aiItems = [
      { description: "Dell Laptop", quantity: 5, unit: "pcs" },
      { description: "Cat6 Cable", quantity: 10, unit: "pcs" },
    ];

    expect(resolveParsedItems(aiItems, "Need 5 laptops and 10 cables")).toHaveLength(2);
  });
});

describe("extractRfqItems", () => {
  it("recovers lines from rawText when stored parse is a merged summary", () => {
    const items = extractRfqItems(
      {
        description:
          "IT hardware requirement including CCTV cameras, desktop PCs, laptops, monitors, network switches, Wi-Fi routers, printers, and UPS systems.",
        quantity: 1,
        unit: "pcs",
      },
      SAMPLE_EMAIL
    );

    expect(items).toHaveLength(8);
    expect(items[0].quantity).toBe(10);
    expect(items[7].quantity).toBe(20);
  });

  it("KAN-140: prefers text lines when stored parse dropped the last item", () => {
    const text =
      "Please quote: 16-port unmanaged switch x 3; CAT6 patch cord 1 m x 50; 24-port CAT6 patch panel (D-Link) x 2; 1000 VA / 1 kVA UPS x 5; 24-inch FHD IPS monitor with HDMI and DisplayPort, qty 15; 27-inch QHD monitor x 4. Prices inclusive of GST, delivery within 7 days to Mathura, 3 year warranty.";
    const stored = {
      items: [
        {
          description: "Please quote: 16-port unmanaged switch",
          quantity: 3,
          unit: "pcs",
        },
        { description: "CAT6 patch cord 1 m", quantity: 50, unit: "pcs" },
        {
          description: "24-port CAT6 patch panel (D-Link)",
          quantity: 2,
          unit: "pcs",
        },
        { description: "1000 VA / 1 kVA UPS", quantity: 5, unit: "pcs" },
        {
          description: "24-inch FHD IPS monitor with HDMI and DisplayPort",
          quantity: 15,
          unit: "pcs",
        },
      ],
    };
    const items = extractRfqItems(stored, text);
    expect(items).toHaveLength(6);
    expect(items[5].description).toBe("27-inch QHD monitor");
    expect(items[5].quantity).toBe(4);
  });

  it("KAN-292: parses leading qty × product lines and comma-separated RFQs", () => {
    const items = extractRfqItems(
      { items: [{ description: "", quantity: 1, unit: "pcs" }] },
      "2 x Dell 24 inch monitor, 1 x HP LaserJet printer"
    );
    expect(items).toHaveLength(2);
    expect(items[0].description).toMatch(/Dell/i);
    expect(items[0].quantity).toBe(2);
    expect(items[1].description).toMatch(/LaserJet/i);
  });

  it("drops stale Qty-only rows from stored parsedSpecs items", () => {
    const items = extractRfqItems(
      {
        quantity: 2,
        items: [
          { description: "2MP Dome Camera", quantity: 2, unit: "pcs" },
          { description: "8CH HD DVR", quantity: 1, unit: "pcs" },
          { description: "CAT6 cable 305m box", quantity: 1, unit: "box" },
          { description: "Qty", quantity: 2, unit: "pcs" },
        ],
      },
      "2MP Dome Camera x 2\n8CH HD DVR x 1\nCAT6 cable 305m box x 1\nQty: 2"
    );
    expect(items).toHaveLength(3);
    expect(items.some((row) => /^qty$/i.test(row.description))).toBe(false);
  });

  it("keeps spreadsheet unit prices on structured items", () => {
    const items = extractRfqItems({
      items: [
        {
          productName: "AERO Panel",
          code: "153002",
          quantity: 2,
          unit: "NOS",
          unitPrice: 42000,
        },
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      description: "AERO Panel",
      code: "153002",
      quantity: 2,
      unitPrice: 42000,
    });
  });
});

describe("looksLikeMergedSummary", () => {
  it("detects collapsed multi-product descriptions", () => {
    expect(
      looksLikeMergedSummary(
        "IT hardware requirement including CCTV cameras, desktop PCs, laptops, monitors, network switches, Wi-Fi routers, printers, and UPS systems."
      )
    ).toBe(true);
    expect(looksLikeMergedSummary("Dell Latitude 5420")).toBe(false);
  });
});
