import { describe, expect, it } from "vitest";
import { MAX_QUOTE_MONEY, amountInWords, indianIntegerWords } from "@/lib/accounting/money";

describe("indianIntegerWords", () => {
  it("formats crore multipliers at and above 1,000", () => {
    expect(indianIntegerWords(1000)).toBe("One Thousand");
    expect(indianIntegerWords(3540)).toBe("Three Thousand Five Hundred Forty");
    expect(indianIntegerWords(100_000)).toBe("One Lakh");
  });

  it("never emits undefined", () => {
    for (const n of [999, 1000, 3540, 99_999, 100_000, 999_999]) {
      const words = indianIntegerWords(n);
      expect(words).not.toContain("undefined");
      expect(words.length).toBeGreaterThan(0);
    }
  });
});

describe("amountInWords", () => {
  it("formats ₹1,000 crore", () => {
    expect(amountInWords(10_000_000_000)).toBe("Rupees One Thousand Crore Only");
    expect(amountInWords(10_000_000_000, "")).toBe(" One Thousand Crore Only");
  });

  it("formats KAN-244 grand total (₹35,40,05,07,293.76)", () => {
    const amount = 35_400_507_293.76;
    expect(amountInWords(amount, "")).toBe(
      " Three Thousand Five Hundred Forty Crore Five Lakh Seven Thousand Two Hundred Ninety Three and Seventy Six Paise Only"
    );
    expect(amountInWords(amount)).toBe(
      "Rupees Three Thousand Five Hundred Forty Crore Five Lakh Seven Thousand Two Hundred Ninety Three and Seventy Six Paise Only"
    );
  });

  it("formats ₹1,00,000 crore and MAX_QUOTE_MONEY without undefined", () => {
    const oneLakhCrore = 1_000_000_000_000;
    expect(amountInWords(oneLakhCrore)).toBe("Rupees One Lakh Crore Only");

    const max = MAX_QUOTE_MONEY;
    const maxWords = amountInWords(max);
    expect(maxWords).not.toContain("undefined");
    expect(maxWords).toMatch(
      /^Rupees Nine Lakh Ninety Nine Thousand Nine Hundred Ninety Nine Crore Ninety Nine Lakh Ninety Nine Thousand Nine Hundred Ninety Nine and Ninety Nine Paise Only$/
    );
  });

  it("keeps behavior for amounts under 1,000 crore", () => {
    expect(amountInWords(0)).toBe("Rupees Zero Only");
    expect(amountInWords(0, "")).toBe(" Zero Only");
    expect(amountInWords(1.25)).toBe("Rupees One and Twenty Five Paise Only");
    expect(amountInWords(12_345)).toBe("Rupees Twelve Thousand Three Hundred Forty Five Only");
    expect(amountInWords(5_00_00_000)).toBe("Rupees Five Crore Only");
    expect(amountInWords(-100)).toBe("Rupees One Hundred Only");
  });

  it("never emits undefined across spot checks", () => {
    const amounts = [
      99_99_99_999.99,
      10_000_000_000,
      35_400_507_293.76,
      1_000_000_000_000,
      MAX_QUOTE_MONEY,
    ];
    for (const amount of amounts) {
      expect(amountInWords(amount)).not.toContain("undefined");
      expect(amountInWords(amount, "")).not.toContain("undefined");
    }
  });
});