import { normalizePhone } from "@/lib/telemarketing/import";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

const PHONE_ERROR =
  "Enter a valid phone number (10 digits, or +91 followed by 10 digits)";

export function validatePhoneInput(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: "" };
  }
  if (/[a-zA-Z]/.test(trimmed)) {
    return { ok: false, error: PHONE_ERROR };
  }
  const digitCount = trimmed.replace(/\D/g, "").length;
  if (digitCount === 0) {
    return { ok: false, error: PHONE_ERROR };
  }
  if (digitCount > 12) {
    return { ok: false, error: PHONE_ERROR };
  }
  const digits = normalizePhone(trimmed);
  if (!digits) {
    return { ok: false, error: PHONE_ERROR };
  }
  return { ok: true, value: digits };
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