import { describe, expect, it } from "vitest";
import {
  buildVendorMappingQueryParams,
  vendorMappingHref,
} from "@/lib/vendor-mapping-url";

describe("vendor mapping URL sync", () => {
  it("keeps vendorId when selecting a vendor in By vendor view", () => {
    const params = buildVendorMappingQueryParams(new URLSearchParams("tab=vendor"), {
      tab: "vendor",
      vendorId: "vendor-abc",
    });
    expect(params.get("tab")).toBe("vendor");
    expect(params.get("vendorId")).toBe("vendor-abc");
  });

  it("preserves vendorId on vendor tab when only refreshing other query keys", () => {
    const current = new URLSearchParams("tab=vendor&vendorId=vendor-abc");
    const params = buildVendorMappingQueryParams(current, {
      tab: "vendor",
      preserveVendorId: "vendor-abc",
    });
    expect(params.get("vendorId")).toBe("vendor-abc");
  });

  it("does not strip vendorId when vendor tab sync omits vendorId but preserve is set", () => {
    const current = new URLSearchParams("tab=vendor&vendorId=cmw123");
    const href = vendorMappingHref("/admin/vendors", current, {
      tab: "vendor",
      preserveVendorId: "cmw123",
    });
    expect(href).toContain("vendorId=cmw123");
    expect(href).toContain("tab=vendor");
  });

  it("clears vendorId when switching to category tab", () => {
    const current = new URLSearchParams("tab=vendor&vendorId=vendor-abc");
    const params = buildVendorMappingQueryParams(current, {
      tab: "category",
    });
    expect(params.get("tab")).toBeNull();
    expect(params.get("vendorId")).toBeNull();
  });
});