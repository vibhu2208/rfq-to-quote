import { z } from "zod";
import { vendorPhoneFieldError } from "@/lib/lead-phone";
import {
  normalizeVendorSupplierInput,
  vendorSupplierFieldErrors,
} from "@/lib/vendor-supplier-fields";

const optionalEmailSchema = z.union([
  z.string().trim().email("Enter a valid email address"),
  z.literal(""),
]);

export function vendorEmailFieldError(value: string): string | null {
  const email = String(value ?? "").trim();
  if (!email) return null;
  const parsed = optionalEmailSchema.safeParse(email);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? "Enter a valid email address";
  }
  return null;
}

export type VendorFormContactLike = {
  name: string;
  email: string;
  phone: string;
};

export type VendorFormLike = {
  name: string;
  email: string;
  phone: string;
  whatsappId: string;
  gstin?: string;
  pan?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  contacts: VendorFormContactLike[];
};

export type VendorFormFieldErrorsOptions = {
  /** When false, omit empty-name error (for initial Add vendor UI). */
  showNameRequired?: boolean;
};

function contactRowActive(contact: VendorFormContactLike): boolean {
  return Boolean(
    contact.name.trim() || contact.email.trim() || contact.phone.trim()
  );
}

/** Flat field id → message for inline vendor form errors. */
export function vendorFormFieldErrors(
  form: VendorFormLike,
  options: VendorFormFieldErrorsOptions = {}
): Record<string, string> {
  const errors: Record<string, string> = {};
  const showNameRequired = options.showNameRequired !== false;
  if (showNameRequired && !form.name.trim()) {
    errors.name = "Name is required";
  }
  const vendorPhone = vendorPhoneFieldError(form.phone);
  if (vendorPhone) errors.phone = vendorPhone;
  const whatsapp = vendorPhoneFieldError(form.whatsappId);
  if (whatsapp) errors.whatsappId = whatsapp;
  const vendorEmail = vendorEmailFieldError(form.email);
  if (vendorEmail) errors.email = vendorEmail;

  for (const [field, message] of Object.entries(
    vendorSupplierFieldErrors(normalizeVendorSupplierInput(form))
  )) {
    errors[field] = message;
  }

  form.contacts.forEach((contact, index) => {
    if (!contactRowActive(contact)) return;
    const phoneErr = vendorPhoneFieldError(contact.phone);
    if (phoneErr) errors[`contacts.${index}.phone`] = phoneErr;
    const emailErr = vendorEmailFieldError(contact.email);
    if (emailErr) errors[`contacts.${index}.email`] = emailErr;
  });

  return errors;
}

export function vendorFormIsValid(form: VendorFormLike): boolean {
  return Object.keys(vendorFormFieldErrors(form, { showNameRequired: true })).length === 0;
}

/** When POC rows exist, exactly one must be primary — do not clear the last primary via checkbox. */
export function applyVendorContactPrimaryChange<
  T extends { isPrimary: boolean },
>(contacts: T[], index: number, checked: boolean): T[] {
  if (contacts.length === 0) return contacts;
  if (checked) {
    return contacts.map((row, rowIndex) => ({
      ...row,
      isPrimary: rowIndex === index,
    }));
  }
  if (contacts[index]?.isPrimary && contacts.filter((c) => c.isPrimary).length <= 1) {
    return contacts;
  }
  return contacts.map((row, rowIndex) => ({
    ...row,
    isPrimary: rowIndex === index ? false : row.isPrimary,
  }));
}

/** Keep the first primary POC when loading or saving; default to index 0 if none marked. */
export function normalizeVendorContactPrimaries<
  T extends { isPrimary: boolean },
>(contacts: T[]): T[] {
  if (contacts.length === 0) return contacts;
  const firstPrimary = contacts.findIndex((c) => c.isPrimary);
  const primaryIndex = firstPrimary >= 0 ? firstPrimary : 0;
  return contacts.map((contact, index) => ({
    ...contact,
    isPrimary: index === primaryIndex,
  }));
}