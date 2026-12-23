import { describe, expect, it } from "vitest";
import { vendorInputSchema } from "@/lib/vendor-schema";

const validVendor = {
  name: "Acme Supplies",
  phone: "",
  email: "",
  whatsappId: "",
  preferredChannel: "EMAIL" as const,
  active: true,
  categories: [{ category: "Electronics", subcategory: "", keywords: [] }],
  contacts: [
    {
      name: "Bob",
      email: "bob@example.com",
      phone: "+919876543210",
      role: "",
      isPrimary: true,
      vendorCategoryId: null,
      category: "",
      subcategory: "",
    },
  ],
};

describe("vendorInputSchema contact validation", () => {
  it("returns 400-shaped field errors for bad email and phone", () => {
    const parsed = vendorInputSchema.safeParse({
      ...validVendor,
      name: "",
      email: "a@",
      phone: "12ab",
      contacts: [
        {
          ...validVendor.contacts[0],
          email: "x@",
          phone: "abc",
        },
      ],
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const flat = parsed.error.flatten();
    expect(flat.fieldErrors.name?.length).toBeGreaterThan(0);
    expect(flat.fieldErrors.email?.length).toBeGreaterThan(0);
    expect(flat.fieldErrors.phone?.length).toBeGreaterThan(0);
  });

  it("rejects invalid supplier GSTIN on vendor POST body", () => {
    const parsed = vendorInputSchema.safeParse({
      ...validVendor,
      gstin: "not-valid",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.flatten().fieldErrors.gstin?.length).toBeGreaterThan(0);
  });
});