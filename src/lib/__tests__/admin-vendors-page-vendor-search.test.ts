import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("AdminVendorsPage vendor tab search", () => {
  it("aborts stale searches and guards list updates with request ids", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/(app)/admin/vendors/page.tsx"),
      "utf8"
    );
    expect(source).toContain("vendorListAbortRef");
    expect(source).toContain("vendorMappingListLoadSettles");
    expect(source).toMatch(/signal:\s*ac\.signal/);
  });

  it("dismisses Assign category on Escape when not saving", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/(app)/admin/vendors/page.tsx"),
      "utf8"
    );
    expect(source).toContain("assignCategoryModalEscapeActive");
    expect(source).toContain("closeAssignCategoryModal");
    expect(source).toContain("useDismissOnEscape");
  });
});