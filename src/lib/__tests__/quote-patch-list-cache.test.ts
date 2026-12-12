import { describe, expect, it, vi, beforeEach } from "vitest";

const invalidateQuoteListCaches = vi.fn();

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: (...args: unknown[]) => invalidateQuoteListCaches(...args),
}));

vi.mock("@/lib/prisma", () => {
  const existing = {
    id: "q-patch-cache",
    quoteNumber: "Q-PATCH-CACHE",
    status: "DRAFT",
    version: 1,
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    buyerName: "Buyer",
    buyerCompany: "",
    buyerEmail: "",
    buyerPhone: "",
    buyerState: "",
    buyerAddress: "",
    buyerGstin: "",
    withGst: true,
    showHsn: false,
    showUnit: false,
    gstMode: "AUTO",
    notes: "",
    quoteName: "",
    introText: "",
    termsText: "",
    closingText: "",
    issuedAt: null,
    sentAt: null,
    rfqId: null,
  };
  return {
    prisma: {
      quote: {
        findUnique: vi.fn(async (args?: { select?: Record<string, boolean> }) => {
          if (args?.select?.sentAt && Object.keys(args.select).length === 1) {
            return { sentAt: null };
          }
          return existing;
        }),
        update: vi.fn(async () => ({
          ...existing,
          status: "SENT",
          version: 2,
          sentAt: new Date("2026-01-02T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        })),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => ({
          ...existing,
          status: "SENT",
          version: 2,
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        })),
      },
    },
  };
});

import { patchQuoteScalarsOnly } from "@/lib/quote-persist";

describe("patchQuoteScalarsOnly list cache invalidation", () => {
  beforeEach(() => {
    invalidateQuoteListCaches.mockClear();
  });

  it("calls invalidateQuoteListCaches after a successful scalar PATCH", async () => {
    const res = await patchQuoteScalarsOnly("q-patch-cache", {
      status: "SENT",
      fieldBases: { status: "DRAFT" },
    } as Parameters<typeof patchQuoteScalarsOnly>[1]);
    expect(res.status).toBe(200);
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(invalidateQuoteListCaches).toHaveBeenCalledTimes(1);
  });
});