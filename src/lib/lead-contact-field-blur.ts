import { leadEmailFieldError } from "@/lib/lead-email";
import { leadPhoneFieldError } from "@/lib/lead-phone";

export type LeadContactBlurField = "customerEmail" | "customerPhone";

export function trimLeadContactFieldValue(
  field: LeadContactBlurField,
  value: string
): string {
  return value.trim();
}

export function leadContactFieldError(
  field: LeadContactBlurField,
  trimmed: string
): string | null {
  if (field === "customerEmail") return leadEmailFieldError(trimmed);
  return leadPhoneFieldError(trimmed);
}

export type LeadContactBlurSaveIntent =
  | { action: "noop_clear_error" }
  | { action: "reject"; error: string }
  | { action: "patch"; value: string };

export function leadContactBlurSaveIntent(
  field: LeadContactBlurField,
  value: string,
  previous: string
): LeadContactBlurSaveIntent {
  const trimmed = trimLeadContactFieldValue(field, value);
  if (trimmed === previous) {
    return { action: "noop_clear_error" };
  }
  const err = leadContactFieldError(field, trimmed);
  if (err) {
    return { action: "reject", error: err };
  }
  return { action: "patch", value: trimmed };
}

export function parseLeadPatchFieldErrors(data: {
  error?: string | { fieldErrors?: Record<string, string[]> };
  fieldErrors?: Record<string, string[]>;
}): {
  customerEmail?: string;
  customerPhone?: string;
  generic?: string;
} {
  const fieldErrors =
    data.fieldErrors ||
    (typeof data.error === "object" && data.error && "fieldErrors" in data.error
      ? (data.error.fieldErrors as Record<string, string[]>)
      : undefined);
  const customerPhone = fieldErrors?.customerPhone?.[0];
  const customerEmail = fieldErrors?.customerEmail?.[0];
  if (customerPhone || customerEmail) {
    return {
      ...(customerEmail ? { customerEmail } : {}),
      ...(customerPhone ? { customerPhone } : {}),
    };
  }
  const generic =
    typeof data.error === "string"
      ? data.error
      : data.error
        ? "Save failed"
        : "Save failed";
  return { generic };
}