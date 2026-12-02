import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
}));

describe("quotes-list-stats-cache", () => {
  it("invalidateQuoteListCaches revalidates both list KPI tags", async () => {
    const { revalidateTag } = await import("next/cache");
    const {
      invalidateQuoteListCaches,
      QUOTE_ASSIST_KPI_TAG,
      QUOTE_LIST_STATS_TAG,
    } = await import("@/lib/quotes-list-stats-cache");

    vi.mocked(revalidateTag).mockClear();
    invalidateQuoteListCaches();

    expect(revalidateTag).toHaveBeenCalledWith(QUOTE_LIST_STATS_TAG, { expire: 0 });
    expect(revalidateTag).toHaveBeenCalledWith(QUOTE_ASSIST_KPI_TAG, { expire: 0 });
  });
});