import {
  contactRequiresPhoneOrEmail,
  validateContactNameInput,
  validateEmailInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";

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
  const nameCheck = validateContactNameInput(row.name);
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
  return contacts.some((row) => {
    const fieldErrors = telemarketingNewContactRowFieldErrors(row);
    return Boolean(fieldErrors.name || fieldErrors.phone || fieldErrors.email);
  });
}