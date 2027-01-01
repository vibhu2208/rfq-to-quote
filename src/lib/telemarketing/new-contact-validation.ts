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

export function telemarketingDuplicatePhoneRowMessage(otherRowIndices: number[]): string {
  const rows = [...new Set(otherRowIndices.map((i) => i + 1))].sort((a, b) => a - b);
  if (rows.length === 0) return "Duplicate phone number";
  if (rows.length === 1) {
    return `Duplicate phone number (also in row ${rows[0]})`;
  }
  return `Duplicate phone number (also in rows ${rows.join(", ")})`;
}

function duplicatePhoneErrorsByRow(
  contacts: TelemarketingNewContactDraft[]
): Record<number, string> {
  const byKey = new Map<string, number[]>();
  contacts.forEach((row, index) => {
    const phoneKey = telemarketingPhoneDedupKey(row.phone);
    if (!phoneKey) return;
    const bucket = byKey.get(phoneKey) || [];
    bucket.push(index);
    byKey.set(phoneKey, bucket);
  });
  const errors: Record<number, string> = {};
  for (const indices of byKey.values()) {
    if (indices.length < 2) continue;
    for (const index of indices) {
      errors[index] = telemarketingDuplicatePhoneRowMessage(
        indices.filter((i) => i !== index)
      );
    }
  }
  return errors;
}

/** Per-row field errors including live duplicate-phone messages for the modal. */
export function telemarketingNewContactRowErrorsForIndex(
  contacts: TelemarketingNewContactDraft[],
  index: number
): TelemarketingNewContactRowFieldErrors {
  const row = contacts[index];
  const fieldErrors = telemarketingNewContactRowFieldErrors({
    name: String(row?.name ?? "").trim(),
    phone: String(row?.phone ?? "").trim(),
    email: String(row?.email ?? "").trim(),
  });
  const dup = duplicatePhoneErrorsByRow(contacts)[index];
  if (!dup) return fieldErrors;
  return { ...fieldErrors, phone: fieldErrors.phone || dup };
}

export function telemarketingNewContactsRowErrorsByIndex(
  contacts: TelemarketingNewContactDraft[]
): TelemarketingNewContactRowFieldErrors[] {
  return contacts.map((_, index) =>
    telemarketingNewContactRowErrorsForIndex(contacts, index)
  );
}

/** Row-level field errors plus duplicate phones within the modal submission. */
export function telemarketingNewContactsSubmissionErrors(
  contacts: TelemarketingNewContactDraft[]
): Record<number, string> {
  const errors: Record<number, string> = {};
  const duplicatePhones = duplicatePhoneErrorsByRow(contacts);

  contacts.forEach((row, index) => {
    const rowErrors = telemarketingNewContactRowErrorsForIndex(contacts, index);
    const first =
      rowErrors.name || rowErrors.phone || rowErrors.email || "";
    if (first) {
      errors[index] = first;
      return;
    }
    if (duplicatePhones[index]) {
      errors[index] = duplicatePhones[index];
    }
  });

  return errors;
}