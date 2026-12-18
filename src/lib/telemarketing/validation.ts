import { phoneFieldError } from "@/lib/lead-phone";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

export function validatePhoneInput(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: "" };
  }
  const err = phoneFieldError(trimmed);
  if (err) {
    return { ok: false, error: err };
  }
  return { ok: true, value: trimmed };
}

export function validateEmailInput(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: "" };
  }
  const lower = trimmed.toLowerCase();
  if (!EMAIL_RE.test(lower)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  return { ok: true, value: lower };
}

export function contactRequiresPhoneOrEmail(phone: string, email: string) {
  return Boolean(phone.trim() || email.trim());
}

export function validateContactNameInput(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Contact name cannot be empty" };
  }
  return { ok: true, value: trimmed };
}