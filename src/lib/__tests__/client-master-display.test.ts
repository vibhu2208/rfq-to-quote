import { describe, expect, it } from "vitest";
import {
  normalizeMasterDisplayText,
  prepareClientMasterDetailView,
  shouldShowClientMasterField,
} from "@/lib/client-master-display";
import { groupMasterData } from "@/lib/master-data";

describe("normalizeMasterDisplayText", () => {
  it("fixes the Libilities typo", () => {
    expect(normalizeMasterDisplayText("Libilities")).toBe("Liabilities");
    expect(normalizeMasterDisplayText("Primary Libilities group")).toBe(
      "Primary Liabilities group"
    );
  });
});

describe("shouldShowClientMasterField", () => {
  const record = {
    CityName: "DELHI",
    ClientCity: "10318",
    StateName: "DELHI",
    ClientState: "3",
    CountryName: "India",
    ClientCountry: "0",
    ClientTypeName: "Regular",
    ClientType: "1",
    ManageName: "Ravi",
    ManagedBy: "42",
    GroupNatureName: "Libilities",
  };

  it("hides raw FK codes when a readable name exists", () => {
    expect(shouldShowClientMasterField("ClientCity", record)).toBe(false);
    expect(shouldShowClientMasterField("ClientState", record)).toBe(false);
    expect(shouldShowClientMasterField("ClientType", record)).toBe(false);
    expect(shouldShowClientMasterField("ManagedBy", record)).toBe(false);
  });

  it("hides zero-like country codes without a name", () => {
    expect(
      shouldShowClientMasterField("ClientCountry", { ClientCountry: "0" })
    ).toBe(false);
  });

  it("keeps readable name fields", () => {
    expect(shouldShowClientMasterField("CityName", record)).toBe(true);
    expect(shouldShowClientMasterField("GroupNatureName", record)).toBe(true);
  });
});

describe("prepareClientMasterDetailView", () => {
  it("omits hidden FK fields and normalizes typo values", () => {
    const out = prepareClientMasterDetailView(
      {
        ClientName: "A SETHI SONS",
        CityName: "DELHI",
        ClientCity: "10318",
        ClientTypeName: "Regular",
        ClientType: "1",
        GroupNatureName: "Libilities",
      },
      { legalName: "A SETHI SONS" }
    );
    expect(out.ClientCity).toBeUndefined();
    expect(out.ClientType).toBeUndefined();
    expect(out.GroupNatureName).toBe("Liabilities");
    expect(out.CityName).toBe("DELHI");
  });
});

describe("groupMasterData client drawer", () => {
  it("does not surface hidden FK fields in grouped output", () => {
    const groups = groupMasterData(
      {
        CityName: "DELHI",
        ClientCity: "10318",
        ClientTypeName: "Regular",
        ClientType: "1",
      },
      "client"
    );
    const keys = groups.flatMap((g) => g.fields.map((f) => f.key));
    expect(keys).toContain("CityName");
    expect(keys).not.toContain("ClientCity");
    expect(keys).not.toContain("ClientType");
  });
});