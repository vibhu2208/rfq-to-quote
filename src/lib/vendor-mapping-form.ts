export type NewVendorMapFormFields = {
  name: string;
  email: string;
};

export type NewVendorMapValidationResult =
  | { valid: true }
  | { valid: false; messages: string[]; fields: Array<"name" | "email"> };

const OPTIONAL_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Client-side checks before POSTing a new vendor map from the Add vendors modal. */
export function validateNewVendorMapForm(
  fields: NewVendorMapFormFields
): NewVendorMapValidationResult {
  const messages: string[] = [];
  const fieldSet = new Set<"name" | "email">();
  const name = String(fields.name || "").trim();
  if (!name) {
    messages.push("Vendor name is required.");
    fieldSet.add("name");
  }
  const email = String(fields.email || "").trim();
  if (email && !OPTIONAL_EMAIL_PATTERN.test(email)) {
    messages.push("Enter a valid email or leave it blank.");
    fieldSet.add("email");
  }
  if (messages.length > 0) {
    return { valid: false, messages, fields: [...fieldSet] };
  }
  return { valid: true };
}

export function isNewVendorMapSubmittable(fields: NewVendorMapFormFields): boolean {
  return validateNewVendorMapForm(fields).valid;
}

/** True when the required vendor name field is filled (Save may stay enabled). */
export function hasNewVendorMapRequiredFields(
  fields: Pick<NewVendorMapFormFields, "name">
): boolean {
  return Boolean(String(fields.name || "").trim());
}

export const NEW_VENDOR_MAP_SAVE_DISABLED_TITLE =
  "Enter a vendor name to save this mapping.";