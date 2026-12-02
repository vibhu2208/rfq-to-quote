import { describe, expect, it } from "vitest";
import {
  leadContactNormFields,
  leadContactNormPatch,
  normalizeLeadEmailNorm,
  normalizeLeadPhoneNorm,
} from "@/lib/leads/contact-norm";

describe("lead contact normalization", () => {
  it("uses last 10 digits for phone norm", () => {
    expect(normalizeLeadPhoneNorm("+91 98-220 45117")).toBe("9822045117");
    expect(normalizeLeadPhoneNorm("123")).toBe("");
  });

  it("lowercases email norm", () => {
    expect(normalizeLeadEmailNorm("  User@Example.COM ")).toBe("user@example.com");
  });

  it("patch updates only provided fields", () => {
    expect(leadContactNormPatch({ customerPhone: "+91 9000090000" })).toEqual({
      customerPhoneNorm: "9000090000",
    });
    expect(leadContactNormPatch({ customerEmail: "A@b.co" })).toEqual({
      customerEmailNorm: "a@b.co",
    });
  });

  it("create fields include both norms", () => {
    expect(
      leadContactNormFields({
        customerPhone: "90000 90000",
        customerEmail: "x@y.z",
      })
    ).toEqual({
      customerPhoneNorm: "9000090000",
      customerEmailNorm: "x@y.z",
    });
  });
});