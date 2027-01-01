import {
  contactRequiresPhoneOrEmail,
  validateContactNameInput,
  validateEmailInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";
import { telemarketingPhoneDedupKey } from "@/lib/telemarketing/contact-phone-dedup";

export type TelemarketingNewContactDraft = {
  name: string;
  phone: string;
  email: string;
};

export type TelemarketingNewContactRowFieldErrors = {
  name?: string;
  phone?: string;
  email?: string;
};

/** Live inline validation for the new-contact modal. */
export function telemarketingNewContactRowFieldErrors(
  row: TelemarketingNewContactDraft
): TelemarketingNewContactRowFieldErrors {
  const errors: TelemarketingNewContactRowFieldErrors = {};
  const nameCheck = validateContactNameInput(String(row.name ?? "").trim());
  if (!nameCheck.ok) {
    errors.name = nameCheck.error;
  }
  if (!contactRequiresPhoneOrEmail(row.phone, row.email)) {
    errors.phone = "Phone or email is required";
  } else {
    if (row.phone.trim()) {
      const phone = validatePhoneInput(row.phone);
      if (!phone.ok) errors.phone = phone.error;
    }
    if (row.email.trim()) {
      const email = validateEmailInput(row.email);
      if (!email.ok) errors.email = email.error;
    }
  }
  return errors;
}

export function telemarketingNewContactsHaveInvalidFields(
  contacts: TelemarketingNewContactDraft[]
): boolean {
  return Object.keys(telemarketingNewContactsSubmissionErrors(contacts)).length > 0;
}

/** Row-level field errors plus duplicate phones within the modal submission. */
export function telemarketingNewContactsSubmissionErrors(
  contacts: TelemarketingNewContactDraft[]
): Record<number, string> {
  const errors: Record<number, string> = {};
  const phoneOwners = new Map<string, number>();

  contacts.forEach((row, index) => {
    const rowErrors = telemarketingNewContactRowFieldErrors({
      name: row.name.trim(),
      phone: row.phone.trim(),
      email: row.email.trim(),
    });
    const first =
      rowErrors.name || rowErrors.phone || rowErrors.email || "";
    if (first) {
      errors[index] = first;
      return;
    }

    const phoneKey = telemarketingPhoneDedupKey(row.phone);
    if (phoneKey) {
      const prior = phoneOwners.get(phoneKey);
      if (prior != null) {
        errors[index] = "Duplicate phone number in this form";
      } else {
        phoneOwners.set(phoneKey, index);
      }
    }
  });

  return errors;
}