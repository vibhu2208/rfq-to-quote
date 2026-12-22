import { describe, expect, it } from "vitest";
import {
  countNamedSubcategoryRows,
  countUniqueMappedPocs,
  countVendorMappingCategories,
  countVendorMappingSubcategories,
  filterCompanyLevelContacts,
  filterRealCompanyLevelContacts,
  isPlaceholderCompanyPoc,
  canRemoveSubcategoryBucket,
  isCategoryOnlyMapping,
  summarizeTaxonomyCoverage,
  vendorMappingGroupLabel,
} from "@/lib/vendor-mapping-counts";

describe("vendor mapping counts", () => {
  const astekMaps = [
    { category: "Misc", subcategory: "" },
    { category: "NETWORKING", subcategory: "DLINK" },
    { category: "NETWORKING", subcategory: "FIBER" },
    { category: "NETWORKING", subcategory: "NETGEAR" },
  ];

  it("treats empty/whitespace subcategory as category-only", () => {
    expect(isCategoryOnlyMapping({ subcategory: "" })).toBe(true);
    expect(isCategoryOnlyMapping({ subcategory: "   " })).toBe(true);
    expect(isCategoryOnlyMapping({ subcategory: "DLINK" })).toBe(false);
  });

  it("disallows removing category-level buckets only", () => {
    expect(canRemoveSubcategoryBucket("")).toBe(false);
    expect(canRemoveSubcategoryBucket("   ")).toBe(false);
    expect(canRemoveSubcategoryBucket("DLINK")).toBe(true);
  });

  it("counts unique categories, not mapping rows", () => {
    expect(countVendorMappingCategories(astekMaps)).toBe(2);
    expect(
      countVendorMappingCategories([
        { category: "networking", subcategory: "DLINK" },
        { category: "NETWORKING", subcategory: "FIBER" },
      ])
    ).toBe(1);
  });

  it("does not count category-only rows as subcategories", () => {
    expect(countVendorMappingSubcategories(astekMaps)).toBe(3);
    expect(
      countVendorMappingSubcategories([{ category: "Misc", subcategory: "" }])
    ).toBe(0);
  });

  it("labels a category-only group as category-level", () => {
    expect(
      vendorMappingGroupLabel([{ category: "Misc", subcategory: "" }])
    ).toBe("Category-level");
    expect(vendorMappingGroupLabel(astekMaps.filter((row) => row.category === "NETWORKING"))).toBe(
      "3 subcategories"
    );
  });

  it("ignores vendor-name-only company placeholder POCs in counts", () => {
    const regimentPlaceholder = {
      id: "poc-reg",
      name: "107 Regiment",
      role: "",
      email: "",
      phone: "",
      vendorCategoryId: null,
    };
    const realCompany = {
      id: "poc-hq",
      name: "HQ desk",
      role: "",
      email: "hq@regiment.in",
      phone: "",
      vendorCategoryId: null,
    };
    expect(
      isPlaceholderCompanyPoc(regimentPlaceholder, "107 Regiment")
    ).toBe(true);
    expect(isPlaceholderCompanyPoc(realCompany, "107 Regiment")).toBe(false);
    expect(
      filterRealCompanyLevelContacts(
        [regimentPlaceholder, realCompany],
        "107 Regiment"
      )
    ).toHaveLength(1);
  });

  it("counts distinct person names without contact fields as real company POCs", () => {
    const namedOnly = {
      id: "poc-1",
      name: "Ravi Kumar",
      role: "",
      email: "",
      phone: "",
      vendorCategoryId: null,
    };
    expect(isPlaceholderCompanyPoc(namedOnly, "ADEPT INFOWAYS")).toBe(false);
    expect(
      filterRealCompanyLevelContacts([namedOnly], "ADEPT INFOWAYS")
    ).toHaveLength(1);
  });

  it("dedupes mapped POCs across category rows", () => {
    const contacts = [
      {
        id: "poc-1",
        email: "sales@adept.in",
        phone: "9876543210",
        vendorCategoryId: "cat-tft",
      },
      {
        id: "poc-1",
        email: "sales@adept.in",
        phone: "9876543210",
        vendorCategoryId: "cat-misc",
      },
      {
        id: "company-1",
        email: "hq@adept.in",
        phone: "",
        vendorCategoryId: null,
      },
    ];
    expect(countUniqueMappedPocs(contacts)).toBe(1);
    expect(filterCompanyLevelContacts(contacts)).toHaveLength(1);
  });

  it("excludes blank subcategory buckets from named counts", () => {
    expect(
      countNamedSubcategoryRows([
        { subcategory: "" },
        { subcategory: "DLINK" },
        { subcategory: "FIBER" },
      ])
    ).toBe(2);
  });
});

describe("taxonomy coverage summary", () => {
  it("separates named subcategories, category-level links, and gaps", () => {
    const summary = summarizeTaxonomyCoverage([
      {
        category: "Misc",
        subcategories: [{ subcategory: "", vendorCount: 3099 }],
      },
      {
        category: "NETWORKING",
        subcategories: [
          { subcategory: "DLINK", vendorCount: 3 },
          { subcategory: "FIBER", vendorCount: 0 },
        ],
      },
      {
        category: "TFT",
        subcategories: [],
      },
      {
        category: "CABLE",
        subcategories: [],
      },
    ]);

    expect(summary).toMatchObject({
      categories: 4,
      namedSubcategories: 2,
      categoryLevelLinks: 3099,
      vendorLinks: 3102,
      categoriesWithNoNamedSubcategory: 3,
      categoriesWithNoVendors: 2,
      namedSubcategoriesWithNoVendor: 1,
    });
  });
});
