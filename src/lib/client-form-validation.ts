import { hasValidGstinChecksum } from "@/lib/accounting/gsp";
import { leadEmailFieldError } from "@/lib/lead-email";
import { phoneFieldError } from "@/lib/lead-phone";

/** Indian GSTIN: 15 characters (trimmed & uppercased before test). */
const INDIAN_GSTIN_PATTERN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const INDIAN_PINCODE_PATTERN = /^\d{6}$/;

/** Indian PAN: 10 characters (trimmed & uppercased before test). */
const INDIAN_PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const INDIAN_IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const OPENING_BALANCE_PATTERN = /^-?\d+(\.\d+)?$/;

export function clientGstinFieldError(value: string): string | null {
  const gstin = String(value ?? "").trim().toUpperCase();
  if (!gstin) return null;
  if (!INDIAN_GSTIN_PATTERN.test(gstin)) {
    return "Enter a valid 15-character GSTIN";
  }
  return null;
}

/** GSTIN format + mod-36 check digit (used on blur and before save). */
export function clientGstinChecksumFieldError(value: string): string | null {
  const formatErr = clientGstinFieldError(value);
  if (formatErr) return formatErr;
  const gstin = String(value ?? "").trim().toUpperCase();
  if (!gstin) return null;
  if (!hasValidGstinChecksum(gstin)) {
    return "GSTIN check digit is invalid";
  }
  return null;
}

export function clientPanFieldError(value: string): string | null {
  const pan = String(value ?? "").trim().toUpperCase();
  if (!pan) return null;
  if (!INDIAN_PAN_PATTERN.test(pan)) {
    return "Enter a valid 10-character PAN";
  }
  return null;
}

export type ClientOnboardTaxFieldErrors = {
  GSTIN?: string;
  ClientPAN?: string;
};

/** Live inline GSTIN / PAN errors for client onboard (and shared client tax fields). */
export function clientOnboardTaxFieldErrors(
  fields: Pick<Record<string, string>, "GSTIN" | "ClientPAN"> | Record<string, string>
): ClientOnboardTaxFieldErrors {
  const errors: ClientOnboardTaxFieldErrors = {};
  const gstin = clientGstinFieldError(fields.GSTIN ?? "");
  if (gstin) errors.GSTIN = gstin;
  const pan = clientPanFieldError(fields.ClientPAN ?? "");
  if (pan) errors.ClientPAN = pan;
  return errors;
}

export function clientOnboardTaxFieldsValid(
  fields: Pick<Record<string, string>, "GSTIN" | "ClientPAN"> | Record<string, string>
): boolean {
  return Object.keys(clientOnboardTaxFieldErrors(fields)).length === 0;
}

export function clientPincodeFieldError(value: string): string | null {
  const pin = String(value ?? "").trim();
  if (!pin) return null;
  if (!INDIAN_PINCODE_PATTERN.test(pin)) {
    return "Pin code must be 6 digits";
  }
  return null;
}

export function clientEmailFieldError(value: string): string | null {
  return leadEmailFieldError(value);
}

export function clientPhoneFieldError(value: string): string | null {
  return phoneFieldError(value);
}

export function clientOpeningBalanceFieldError(value: string): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  if (!OPENING_BALANCE_PATTERN.test(trimmed)) {
    return "Enter a valid numeric opening balance";
  }
  return null;
}

export function clientIfscFieldError(value: string): string | null {
  const ifsc = String(value ?? "").trim().toUpperCase();
  if (!ifsc) return null;
  if (!INDIAN_IFSC_PATTERN.test(ifsc)) {
    return "Enter a valid 11-character IFSC code";
  }
  return null;
}

export type ClientOnboardContactLike = {
  email: string;
  phone: string;
};

const CLIENT_EMAIL_KEYS = ["ClientEmail"] as const;
const CLIENT_PHONE_KEYS = ["ClientPhone1", "ClientPhone2"] as const;

/** Live inline errors for client onboard fields (tax, pin, email, phone, contacts). */
export function clientOnboardFieldErrors(
  fields: Record<string, string>,
  contacts: ClientOnboardContactLike[] = []
): Record<string, string> {
  const errors: Record<string, string> = {
    ...clientOnboardTaxFieldErrors(fields),
  };

  const pin = clientPincodeFieldError(fields.ClientPinCode ?? "");
  if (pin) errors.ClientPinCode = pin;

  const openingBalance = clientOpeningBalanceFieldError(fields.OpBal ?? "");
  if (openingBalance) errors.OpBal = openingBalance;

  const ifsc = clientIfscFieldError(fields.ClientIFSCCode ?? "");
  if (ifsc) errors.ClientIFSCCode = ifsc;

  for (const key of CLIENT_EMAIL_KEYS) {
    const err = clientEmailFieldError(fields[key] ?? "");
    if (err) errors[key] = err;
  }
  for (const key of CLIENT_PHONE_KEYS) {
    const err = clientPhoneFieldError(fields[key] ?? "");
    if (err) errors[key] = err;
  }

  contacts.forEach((contact, index) => {
    const emailErr = clientEmailFieldError(contact.email);
    if (emailErr) errors[`contact.${index}.email`] = emailErr;
    const phoneErr = clientPhoneFieldError(contact.phone);
    if (phoneErr) errors[`contact.${index}.phone`] = phoneErr;
  });

  return errors;
}

export function clientOnboardFieldsValid(
  fields: Record<string, string>,
  contacts: ClientOnboardContactLike[] = []
): boolean {
  if (clientGstinChecksumFieldError(fields.GSTIN ?? "")) return false;
  return Object.keys(clientOnboardFieldErrors(fields, contacts)).length === 0;
}

/** API validation for full client onboard — same rules as the modal. */
export function clientOnboardServerReject(
  fields: Record<string, string>,
  contacts: ClientOnboardContactLike[] = []
): { error: string; fieldErrors: Record<string, string> } | null {
  const checksum = clientGstinChecksumFieldError(fields.GSTIN ?? "");
  const fieldErrors = clientOnboardFieldErrors(fields, contacts);
  if (checksum) {
    fieldErrors.GSTIN = checksum;
  }
  if (Object.keys(fieldErrors).length === 0) return null;
  const error =
    fieldErrors.OpBal ||
    fieldErrors.ClientIFSCCode ||
    fieldErrors.GSTIN ||
    Object.values(fieldErrors)[0] ||
    "Invalid client fields";
  return { error, fieldErrors };
}