import { describe, expect, it } from "vitest";
import {
  invoiceIssueBlockTitle,
  invoiceIssueBlocked,
  invoiceIsDuplicateDraft,
} from "@/lib/invoice-issue-guard";

describe("invoice issue client guard", () => {
  it("detects duplicate draft when an issued sibling exists", () => {
    expect(
      invoiceIsDuplicateDraft("DRAFT", { id: "inv-2", number: "INV0002" })
    ).toBe(true);
    expect(invoiceIsDuplicateDraft("DRAFT", null)).toBe(false);
    expect(invoiceIsDuplicateDraft("ISSUED", { id: "inv-2" })).toBe(false);
  });

  it("blocks issue for duplicate draft or missing GSTIN", () => {
    expect(
      invoiceIssueBlocked({
        status: "DRAFT",
        hasGstin: true,
        duplicateDraft: true,
      })
    ).toBe(true);
    expect(
      invoiceIssueBlocked({
        status: "DRAFT",
        hasGstin: false,
        duplicateDraft: false,
      })
    ).toBe(true);
    expect(
      invoiceIssueBlocked({
        status: "DRAFT",
        hasGstin: true,
        duplicateDraft: false,
      })
    ).toBe(false);
    expect(
      invoiceIssueBlocked({
        status: "ISSUED",
        hasGstin: false,
        duplicateDraft: true,
      })
    ).toBe(false);
  });

  it("returns tooltip copy for duplicate draft before GSTIN", () => {
    expect(
      invoiceIssueBlockTitle({ duplicateDraft: true, hasGstin: false })
    ).toContain("already has an issued tax invoice");
    expect(
      invoiceIssueBlockTitle({ duplicateDraft: false, hasGstin: false })
    ).toContain("GSTIN");
    expect(
      invoiceIssueBlockTitle({ duplicateDraft: false, hasGstin: true })
    ).toBeUndefined();
  });
});