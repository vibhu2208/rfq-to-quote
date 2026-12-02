import { describe, expect, it } from "vitest";
import { leadEmailFieldError } from "@/lib/lead-email";

describe("leadEmailFieldError", () => {
  it("allows empty email", () => {
    expect(leadEmailFieldError("")).toBeNull();
    expect(leadEmailFieldError("   ")).toBeNull();
  });

  it("accepts a valid address", () => {
    expect(leadEmailFieldError("buyer@example.com")).toBeNull();
  });

  it("rejects invalid addresses", () => {
    expect(leadEmailFieldError("not-an-email")).toBeTruthy();
    expect(leadEmailFieldError("a@")).toBeTruthy();
  });
});