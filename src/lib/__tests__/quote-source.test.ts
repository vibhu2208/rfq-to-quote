import { describe, expect, it } from "vitest";
import {
  quoteLeadSourceDetail,
  quoteSourceFromRfqChannel,
  quoteSourceLabel,
} from "@/lib/quote-source";
import {
  RFQ_FOR_QUOTE_SELECT,
  RFQ_FOR_QUOTE_SELECT_SLIM,
} from "@/lib/quote-from-rfq";

describe("lead quote convert select", () => {
  it("loads the lead channel so the quote source can copy it", () => {
    expect(RFQ_FOR_QUOTE_SELECT.channel).toBe(true);
    expect(RFQ_FOR_QUOTE_SELECT_SLIM.channel).toBe(true);
  });
});

describe("quoteSourceFromRfqChannel", () => {
  it("copies the lead channel onto the quote source", () => {
    expect(quoteSourceFromRfqChannel("WHATSAPP")).toBe("WHATSAPP");
    expect(quoteSourceFromRfqChannel("EMAIL")).toBe("EMAIL");
    expect(quoteSourceFromRfqChannel("WEB_FORM")).toBe("WEB_FORM");
    expect(quoteSourceFromRfqChannel("MARKETPLACE")).toBe("MARKETPLACE");
    expect(quoteSourceFromRfqChannel("MANUAL")).toBe("MANUAL");
    expect(quoteSourceFromRfqChannel("REFERRAL")).toBe("REFERRAL");
    expect(quoteSourceFromRfqChannel("IMPORT")).toBe("IMPORT");
    expect(quoteSourceFromRfqChannel("API")).toBe("API");
    expect(quoteSourceFromRfqChannel("OTHER")).toBe("OTHER");
  });
});

describe("quoteSourceLabel", () => {
  it("labels a blank quote as Manual Entry and a lead quote by its channel", () => {
    expect(quoteSourceLabel("MANUAL_ENTRY")).toBe("Manual Entry");
    expect(quoteSourceLabel("WHATSAPP")).toBe("WhatsApp");
    expect(quoteSourceLabel("EMAIL")).toBe("Email");
    expect(quoteSourceLabel("WEB_FORM")).toBe("Web form");
    expect(quoteSourceLabel("MARKETPLACE")).toBe("Marketplace");
    expect(quoteSourceLabel("MANUAL")).toBe("Manual");
    expect(quoteSourceLabel("REFERRAL")).toBe("Referral");
    expect(quoteSourceLabel("IMPORT")).toBe("Import");
    expect(quoteSourceLabel("API")).toBe("API");
    expect(quoteSourceLabel("OTHER")).toBe("Other");
  });
});

describe("quoteLeadSourceDetail", () => {
  it("shows the lead number with the company, then the contact, then the subject", () => {
    expect(
      quoteLeadSourceDetail({
        id: "1",
        leadNumber: "L-2026-00008",
        customerCompany: "Acme Traders",
        customerName: "Ravi",
        subject: "Pump RFQ",
      })
    ).toBe("L-2026-00008 · Acme Traders");
    expect(
      quoteLeadSourceDetail({
        id: "1",
        leadNumber: "L-2026-00008",
        customerCompany: "  ",
        customerName: "Ravi",
        subject: "Pump RFQ",
      })
    ).toBe("L-2026-00008 · Ravi");
    expect(
      quoteLeadSourceDetail({
        id: "1",
        leadNumber: "L-2026-00008",
        customerCompany: "",
        customerName: "",
        subject: "Pump RFQ",
      })
    ).toBe("L-2026-00008 · Pump RFQ");
  });
});
