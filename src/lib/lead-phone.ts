import { z } from "zod";

const PHONE_SEGMENT_CHARS = /^\+?[\d\s\-()]+$/;

export type PhoneFieldErrorOptions = {
  minDigits?: number;
  maxDigits?: number;
};

const PHONE_FORMAT_MESSAGE =
  "Phone must be digits with an optional leading + (spaces, dashes, or parentheses allowed); separate multiple numbers with / or ,";

/** Split imported multi-phone strings (e.g. `9350018200/9311663813`). */
export function splitPhoneSegments(value: string): string[] {
  return String(value ?? "")
    .split(/[/,]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function phoneSegmentFieldError(
  segment: string,
  options?: PhoneFieldErrorOptions
): string | null {
  const minDigits = options?.minDigits ?? 7;
  const maxDigits = options?.maxDigits ?? 15;
  if (!PHONE_SEGMENT_CHARS.test(segment)) {
    return PHONE_FORMAT_MESSAGE;
  }
  const digits = segment.replace(/\D/g, "");
  if (digits.length < minDigits || digits.length > maxDigits) {
    return `Phone must contain ${minDigits}–${maxDigits} digits`;
  }
  if (digits.length === 10 && digits.startsWith("0")) {
    return "Remove the leading 0 — Indian mobiles are 10 digits starting 6–9 (or use +91)";
  }
  return null;
}

export function phoneFieldError(
  value: string,
  options?: PhoneFieldErrorOptions
): string | null {
  const phone = String(value ?? "").trim();
  if (!phone) return null;
  const segments = splitPhoneSegments(phone);
  if (segments.length === 0) return null;
  for (const segment of segments) {
    const err = phoneSegmentFieldError(segment, options);
    if (err) return err;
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