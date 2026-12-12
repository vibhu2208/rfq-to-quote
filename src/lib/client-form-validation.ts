/** Indian GSTIN: 15 characters (trimmed & uppercased before test). */
const INDIAN_GSTIN_PATTERN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Indian PAN: 10 characters (trimmed & uppercased before test). */
const INDIAN_PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function clientGstinFieldError(value: string): string | null {
  const gstin = String(value ?? "").trim().toUpperCase();
  if (!gstin) return null;
  if (!INDIAN_GSTIN_PATTERN.test(gstin)) {
    return "Enter a valid 15-character GSTIN";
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