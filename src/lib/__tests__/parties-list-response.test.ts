import { describe, expect, it } from "vitest";
import { paginatedPartiesListJson } from "@/lib/parties-list-response";

describe("paginatedPartiesListJson", () => {
  const base = {
    items: [{ id: "p1" }],
    total: 1,
    page: 1,
    pageSize: 50,
    typeRows: [
      { clientTypeName: " Retail " },
      { clientTypeName: null },
      { clientTypeName: "OEM" },
    ],
  };

  it("omits types when includeTypes was not requested", () => {
    const body = paginatedPartiesListJson({ ...base, includeTypes: false });
    expect(body).not.toHaveProperty("types");
    expect(body.items).toHaveLength(1);
  });

  it("includes types when includeTypes was requested", () => {
    const body = paginatedPartiesListJson({ ...base, includeTypes: true });
    expect(body.types).toEqual([" Retail ", "OEM"]);
  });
});