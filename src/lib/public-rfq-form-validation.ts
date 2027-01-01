import { leadEmailFieldError } from "@/lib/lead-email";
import { phoneFieldError } from "@/lib/lead-phone";
import { contactRequiresPhoneOrEmail } from "@/lib/telemarketing/validation";

export type PublicRfqFormDraft = {
  company: string;
  contactName: string;
  productNeeded: string;
  email: string;
  phone: string;
  quantity: string;
  notes: string;
};

export type PublicRfqFormTouched = {
  contactName?: boolean;
  productNeeded?: boolean;
  email?: boolean;
  phone?: boolean;
  quantity?: boolean;
};

export type PublicRfqFormFieldErrors = {
  contactName?: string;
  productNeeded?: string;
  email?: string;
  phone?: string;
  quantity?: string;
};

export function publicRfqQuantityFieldError(value: string): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) {
    return "Quantity must be a positive whole number";
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 1) {
    return "Must be at least 1";
  }
  return null;
}

export function publicRfqFormFieldErrors(
  draft: PublicRfqFormDraft,
  opts: { touched: PublicRfqFormTouched; submitAttempted: boolean }
): PublicRfqFormFieldErrors {
  const { touched, submitAttempted } = opts;
  const show = (field: keyof PublicRfqFormTouched) =>
    Boolean(submitAttempted || touched[field]);

  const errors: PublicRfqFormFieldErrors = {};

  if (show("contactName") && !draft.contactName.trim()) {
    errors.contactName = "Contact name is required";
  }
  if (show("productNeeded") && !draft.productNeeded.trim()) {
    errors.productNeeded = "Product / service needed is required";
  }
  const showEmailFormat =
    show("email") || Boolean(draft.email.trim());
  if (showEmailFormat && draft.email.trim()) {
    const emailErr = leadEmailFieldError(draft.email);
    if (emailErr) errors.email = emailErr;
  }
  const showPhoneFormat = show("phone") || Boolean(draft.phone.trim());
  if (showPhoneFormat && draft.phone.trim()) {
    const phoneErr = phoneFieldError(draft.phone);
    if (phoneErr) errors.phone = phoneErr;
  }
  if (show("quantity")) {
    const qtyErr = publicRfqQuantityFieldError(draft.quantity);
    if (qtyErr) errors.quantity = qtyErr;
  }

  const showContact =
    submitAttempted ||
    touched.email ||
    touched.phone ||
    Boolean(draft.email.trim()) ||
    Boolean(draft.phone.trim());
  if (showContact && !contactRequiresPhoneOrEmail(draft.phone, draft.email)) {
    const message = "Enter a phone number or email address";
    errors.phone = errors.phone ?? message;
    errors.email = errors.email ?? message;
  }

  return errors;
}

export function publicRfqFormHasBlockingErrors(draft: PublicRfqFormDraft): boolean {
  if (!draft.contactName.trim() || !draft.productNeeded.trim()) return true;
  if (draft.email.trim() && leadEmailFieldError(draft.email)) return true;
  if (draft.phone.trim() && phoneFieldError(draft.phone)) return true;
  const qtyErr = publicRfqQuantityFieldError(draft.quantity);
  if (qtyErr) return true;
  if (!contactRequiresPhoneOrEmail(draft.phone, draft.email)) return true;
  return false;
}

export function publicRfqFormCanSubmit(draft: PublicRfqFormDraft): boolean {
  return !publicRfqFormHasBlockingErrors(draft);
}