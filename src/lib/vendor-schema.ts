import { z } from "zod";
import {
  canonicalizeProductCategory,
  PRODUCT_CATEGORIES,
  UNCATEGORIZED_CATEGORY,
} from "@/lib/categories";
import { vendorPhoneFieldError } from "@/lib/lead-phone";
import { vendorEmailFieldError } from "@/lib/vendor-form-validation";
import { visibleVendorContacts } from "@/lib/vendor-detail-display";
import {
  normalizeVendorSupplierInput,
  vendorSupplierFieldErrors,
} from "@/lib/vendor-supplier-fields";

export const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

export const vendorCategorySchema = z.object({
  category: z.string().min(1, "Category is required"),
  subcategory: z.string().optional().default(""),
  keywords: z.array(z.string()).optional().default([]),
});

export const vendorContactSchema = z.object({
  name: z.string().trim().optional().default(""),
  email: z.union([z.string().trim().email(), z.literal("")]).optional().default(""),
  phone: z.string().trim().optional().default(""),
  role: z.string().trim().optional().default(""),
  isPrimary: z.boolean().optional().default(false),
  /** Scope POC to an existing VendorCategory row. */
  vendorCategoryId: z.string().trim().optional().nullable().default(null),
  /** Resolve-on-save when vendorCategoryId is not known yet (Admin mapping). */
  category: z.string().trim().optional().default(""),
  subcategory: z.string().trim().optional().default(""),
});

export const vendorInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required"),
    phone: z.string().trim().optional().default(""),
    email: z.union([z.string().trim().email(), z.literal("")]).optional().default(""),
    whatsappId: z.string().trim().optional().default(""),
    preferredChannel: z.enum(["EMAIL", "WHATSAPP"]).default("EMAIL"),
    active: z.boolean().optional().default(true),
    gstin: z.string().trim().optional().default(""),
    pan: z.string().trim().optional().default(""),
    addressLine1: z.string().trim().optional().default(""),
    city: z.string().trim().optional().default(""),
    state: z.string().trim().optional().default(""),
    categories: z.array(vendorCategorySchema).min(1, "At least one category is required"),
    contacts: z.array(vendorContactSchema).optional().default([]),
  })
  .superRefine((vendor, context) => {
    const supplier = normalizeVendorSupplierInput(vendor);
    for (const [field, message] of Object.entries(vendorSupplierFieldErrors(supplier))) {
      context.addIssue({
        code: "custom",
        path: [field],
        message,
      });
    }
    const hasContactEmail = vendor.contacts.some((contact) => contact.email);
    const hasContactPhone = vendor.contacts.some((contact) => contact.phone);
    if (!vendor.phone && !vendor.email && !hasContactEmail && !hasContactPhone) {
      context.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Phone, email, or a POC contact is required",
      });
    }
    if (vendor.preferredChannel === "WHATSAPP") {
      const waNumber = (vendor.whatsappId || vendor.phone || "").trim();
      const contactWa = vendor.contacts.some(
        (contact) => contact.phone && E164_PATTERN.test(contact.phone)
      );
      if (!contactWa && !E164_PATTERN.test(waNumber)) {
        context.addIssue({
          code: "custom",
          path: vendor.whatsappId ? ["whatsappId"] : ["phone"],
          message:
            "WhatsApp vendors need a number in E.164 format, e.g. +919876543210 (phone, WhatsApp number, or POC phone)",
        });
      }
    }
    const vendorPhoneErr = vendorPhoneFieldError(vendor.phone);
    if (vendorPhoneErr) {
      context.addIssue({
        code: "custom",
        path: ["phone"],
        message: vendorPhoneErr,
      });
    }
    const vendorEmailErr = vendorEmailFieldError(vendor.email);
    if (vendorEmailErr) {
      context.addIssue({
        code: "custom",
        path: ["email"],
        message: vendorEmailErr,
      });
    }
    vendor.contacts.forEach((contact, index) => {
      if (!contact.name && !contact.email && !contact.phone) return;
      const phoneErr = vendorPhoneFieldError(contact.phone);
      if (phoneErr) {
        context.addIssue({
          code: "custom",
          path: ["contacts", index, "phone"],
          message: phoneErr,
        });
      }
      const emailErr = vendorEmailFieldError(contact.email);
      if (emailErr) {
        context.addIssue({
          code: "custom",
          path: ["contacts", index, "email"],
          message: emailErr,
        });
      }
    });
  });

export type VendorInput = z.infer<typeof vendorInputSchema>;

export function normalizeKeywords(value: unknown): string[] {
  const values = Array.isArray(value)
    ? value.map(String)
    : String(value || "").split(/[|,;]/);

  return [
    ...new Set(
      values
        .map((keyword) => keyword.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}

export function normalizeVendorCategory(category: string): string {
  const trimmed = category.trim();
  if (!trimmed) return trimmed;
  const canonical = canonicalizeProductCategory(trimmed);
  if (canonical) return canonical;
  if (
    trimmed === UNCATEGORIZED_CATEGORY ||
    trimmed.toLowerCase() === "general / uncategorized" ||
    trimmed.toLowerCase() === "misc"
  ) {
    return UNCATEGORIZED_CATEGORY;
  }
  const exact = PRODUCT_CATEGORIES.find(
    (candidate) => candidate.toLowerCase() === trimmed.toLowerCase()
  );
  return exact || trimmed;
}

export type VendorContactInput = z.infer<typeof vendorContactSchema>;

export function serializeVendorContacts(
  contacts: Array<{
    id?: string;
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    role?: string | null;
    isPrimary?: boolean;
    vendorCategoryId?: string | null;
    vendorCategory?: {
      id?: string;
      category?: string | null;
      subcategory?: string | null;
    } | null;
  }> | undefined
) {
  const rows = (contacts || []).map((contact) => ({
    id: contact.id,
    name: String(contact.name || "").trim(),
    email: String(contact.email || "").trim(),
    phone: String(contact.phone || "").trim(),
    role: String(contact.role || "").trim(),
    isPrimary: Boolean(contact.isPrimary),
    vendorCategoryId: contact.vendorCategoryId || contact.vendorCategory?.id || null,
    category: String(contact.vendorCategory?.category || "").trim(),
    subcategory: String(contact.vendorCategory?.subcategory || "").trim(),
  }));
  return visibleVendorContacts(rows);
}

/** Match a contact to a VendorCategory id using explicit id or category/subcategory keys. */
export function resolveVendorCategoryId(
  contact: {
    vendorCategoryId?: string | null;
    category?: string | null;
    subcategory?: string | null;
  },
  categories: Array<{ id: string; category: string; subcategory: string }>
): string | null {
  if (contact.vendorCategoryId) {
    const byId = categories.find((row) => row.id === contact.vendorCategoryId);
    if (byId) return byId.id;
  }
  const category = normalizeVendorCategory(String(contact.category || "").trim());
  if (!category) return null;
  const subcategory = String(contact.subcategory || "").trim();
  const match = categories.find(
    (row) =>
      normalizeVendorCategory(row.category) === category &&
      String(row.subcategory || "").trim() === subcategory
  );
  return match?.id || null;
}

export function serializeVendor<T extends {
  name?: string;
  phone?: string | null;
  email?: string | null;
  whatsappId?: string | null;
  categories: Array<{ keywords: unknown }>;
  contacts?: Array<{
    id?: string;
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    role?: string | null;
    isPrimary?: boolean;
    vendorCategoryId?: string | null;
    vendorCategory?: {
      id?: string;
      category?: string | null;
      subcategory?: string | null;
    } | null;
  }>;
  productHistory?: Array<{ lastPrice: unknown }>;
}>(vendor: T) {
  return {
    ...vendor,
    phone: String(vendor.phone || ""),
    email: String(vendor.email || ""),
    whatsappId: String(vendor.whatsappId || ""),
    categories: vendor.categories.map((category) => ({
      ...category,
      keywords: normalizeKeywords(category.keywords),
    })),
    contacts: serializeVendorContacts(vendor.contacts),
    productHistory: vendor.productHistory?.map((history) => ({
      ...history,
      lastPrice: Number(history.lastPrice),
    })),
  };
}
