import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchQuotePdfBlob } from "@/lib/quote-pdf-client";

describe("fetchQuotePdfBlob", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requests preview mode with ?preview=1", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(new Blob(["%PDF"]), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchQuotePdfBlob("quote-42", { preview: true });

    expect(fetchMock).toHaveBeenCalledWith("/api/quotes/quote-42/pdf?preview=1");
  });
});