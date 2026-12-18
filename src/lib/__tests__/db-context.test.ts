import { describe, expect, it } from "vitest";
import "@/lib/db-context-node";
import {
  DEMO_USER_EMAIL,
  dbTargetForEmail,
  getDbTarget,
  runWithDbTarget,
} from "@/lib/db-context";

describe("db target routing", () => {
  it("sends the demo login to the demo database", () => {
    expect(dbTargetForEmail(DEMO_USER_EMAIL)).toBe("demo");
    expect(dbTargetForEmail("Demo@RFQ.local")).toBe("demo");
  });

  it("sends every other login to the main database", () => {
    expect(dbTargetForEmail("admin@example.com")).toBe("main");
    expect(dbTargetForEmail(null)).toBe("main");
  });

  it("keeps the selected database for the current async work", async () => {
    expect(getDbTarget()).toBe("main");
    await runWithDbTarget("demo", async () => {
      expect(getDbTarget()).toBe("demo");
    });
    expect(getDbTarget()).toBe("main");
  });
});
