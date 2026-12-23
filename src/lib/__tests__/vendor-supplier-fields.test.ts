import { describe, expect, it } from "vitest";
import {
  normalizeVendorSupplierInput,
  supplierSnapshotFromParty,
  vendorSupplierFieldErrors,
} from "@/lib/vendor-supplier-fields";
import {
  resolveVendorDisplayCityState,
  resolveVendorDisplayGstin,
} from "@/lib/vendor-detail-display";

describe("normalizeVendorSupplierInput", () => {
  it("uppercases GSTIN and PAN and trims text fields", () => {
    expect(
      normalizeVendorSupplierInput({
        gstin: " 09aacfa1277b1zx ",
        pan: " aacfa1277b ",
        addressLine1: "  Main Rd ",
        city: " Agra ",
        state: " UP ",
      })
    ).toEqual({
      gstin: "09AACFA1277B1ZX",
      pan: "AACFA1277B",
      addressLine1: "Main Rd",
      city: "Agra",
      state: "UP",
    });
  });
});

describe("vendorSupplierFieldErrors", () => {
  it("accepts empty optional supplier fields", () => {
    expect(vendorSupplierFieldErrors(normalizeVendorSupplierInput({}))).toEqual(
      {}
    );
  });

  it("rejects malformed GSTIN", () => {
    const errors = vendorSupplierFieldErrors(
      normalizeVendorSupplierInput({ gstin: "BAD" })
    );
    expect(errors.gstin).toMatch(/15-character GSTIN/i);
  });
});

describe("supplierSnapshotFromParty and display helpers", () => {
  const party = {
    gstin: "09AACFA1277B1ZX",
    pan: "AACFA1277B",
    addresses: [
      {
        type: "BILLING",
        addressLine1: "Industrial Area",
        city: "Agra",
        state: "UP",
      },
    ],
  };

  it("reads billing snapshot for forms", () => {
    expect(supplierSnapshotFromParty(party)).toEqual({
      gstin: "09AACFA1277B1ZX",
      pan: "AACFA1277B",
      addressLine1: "Industrial Area",
      city: "Agra",
      state: "UP",
    });
  });

  it("matches list and detail GSTIN / city-state labels", () => {
    expect(resolveVendorDisplayGstin(party)).toBe("09AACFA1277B1ZX");
    expect(resolveVendorDisplayCityState(party)).toBe("Agra, UP");
  });
});