import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchQuotePdfBlob } from "@/lib/quote-pdf-client";

describe("fetchQuotePdfBlob", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requests preview mode with version cache-buster", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(new Blob(["%PDF"]), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchQuotePdfBlob("quote-42", {
      preview: true,
      versionMs: "1733054400000",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/quotes/quote-42/pdf?preview=1&v=1733054400000",
      { cache: "no-store" }
    );
  });
});