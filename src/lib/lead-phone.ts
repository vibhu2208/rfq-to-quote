import { z } from "zod";

const LEAD_PHONE_CHARS = /^\+?[\d\s-]+$/;

export type PhoneFieldErrorOptions = {
  minDigits?: number;
  maxDigits?: number;
};

export function phoneFieldError(
  value: string,
  options?: PhoneFieldErrorOptions
): string | null {
  const minDigits = options?.minDigits ?? 7;
  const maxDigits = options?.maxDigits ?? 15;
  const phone = String(value ?? "").trim();
  if (!phone) return null;
  if (!LEAD_PHONE_CHARS.test(phone)) {
    return "Phone must be digits with an optional leading + (spaces or dashes allowed)";
  }
  const digits = phone.replace(/\D/g, "");
  if (digits.length < minDigits || digits.length > maxDigits) {
    return `Phone must contain ${minDigits}–${maxDigits} digits`;
  }
  return null;
}

export function leadPhoneFieldError(value: string): string | null {
  return phoneFieldError(value, { minDigits: 7, maxDigits: 15 });
}

/** Vendor + POC phones on /vendors — slightly stricter minimum length. */
export function vendorPhoneFieldError(value: string): string | null {
  return phoneFieldError(value, { minDigits: 10, maxDigits: 15 });
}

export function leadPhoneZodOptional() {
  return z.string().optional().default("").superRefine((val, ctx) => {
    const err = leadPhoneFieldError(val);
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err, path: [] });
    }
  });
}

const LEAD_PHONE_PLACEHOLDER_UPPER = new Set([".", "-", "—", "--", "N/A", "NA"]);

/** Display text for lead phone cells, or null when the value should be hidden. */
export function formatLeadPhoneDisplay(
  phone: string | null | undefined
): string | null {
  const trimmed = String(phone ?? "").trim();
  if (!trimmed) return null;
  if (LEAD_PHONE_PLACEHOLDER_UPPER.has(trimmed.toUpperCase())) return null;
  if (!/\d/.test(trimmed) && /^[\s.\-—–_]+$/u.test(trimmed)) return null;
  return trimmed;
}