import { describe, expect, it } from "vitest";
import { serverTimingHeader, withServerTiming } from "@/lib/server-timing";

describe("server-timing", () => {
  it("includes create sub-metrics in the header", () => {
    const header = serverTimingHeader({
      create: 1200,
      createLeadNo: 80,
      createWrite: 400,
      createActivity: 120,
      createAssign: 200,
    });
    expect(header).toContain("create;dur=1200");
    expect(header).toContain("createLeadNo;dur=80");
    expect(header).toContain("createAssign;dur=200");
  });

  it("sets Server-Timing on JSON responses", () => {
    const res = withServerTiming({ ok: true }, { total: 10 });
    expect(res.headers.get("Server-Timing")).toContain("total;dur=10");
  });

  it("serializes desc on named metrics", () => {
    const header = serverTimingHeader({
      src: { dur: 0, desc: "snapshot" },
    });
    expect(header).toBe('src;dur=0;desc="snapshot"');
  });
});