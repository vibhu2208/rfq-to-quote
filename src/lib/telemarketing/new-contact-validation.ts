import { validateEmailInput, validatePhoneInput } from "@/lib/telemarketing/validation";

export type TelemarketingNewContactDraft = {
  phone: string;
  email: string;
};

export type TelemarketingNewContactRowFieldErrors = {
  phone?: string;
  email?: string;
};

/** Live inline phone/email errors when a non-empty value is invalid. */
export function telemarketingNewContactRowFieldErrors(
  row: TelemarketingNewContactDraft
): TelemarketingNewContactRowFieldErrors {
  const errors: TelemarketingNewContactRowFieldErrors = {};
  if (row.phone.trim()) {
    const phone = validatePhoneInput(row.phone);
    if (!phone.ok) errors.phone = phone.error;
  }
  if (row.email.trim()) {
    const email = validateEmailInput(row.email);
    if (!email.ok) errors.email = email.error;
  }
  return errors;
}

export function telemarketingNewContactsHaveInvalidFields(
  contacts: TelemarketingNewContactDraft[]
): boolean {
  return contacts.some((row) => {
    const fieldErrors = telemarketingNewContactRowFieldErrors(row);
    return Boolean(fieldErrors.phone || fieldErrors.email);
  });
}