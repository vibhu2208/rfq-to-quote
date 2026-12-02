import { z } from "zod";

const LEAD_PHONE_CHARS = /^\+?[\d\s-]+$/;

export function leadPhoneFieldError(value: string): string | null {
  const phone = String(value ?? "").trim();
  if (!phone) return null;
  if (!LEAD_PHONE_CHARS.test(phone)) {
    return "Phone must be digits with an optional leading + (spaces or dashes allowed)";
  }
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return "Phone must contain 7–15 digits";
  }
  return null;
}

export function leadPhoneZodOptional() {
  return z.string().optional().default("").superRefine((val, ctx) => {
    const err = leadPhoneFieldError(val);
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err, path: [] });
    }
  });
}