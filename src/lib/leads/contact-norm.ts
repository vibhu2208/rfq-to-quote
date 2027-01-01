/** Digits-only phone; last 10 for dedupe index (India mobile). */
export function normalizeLeadPhoneNorm(phone: string | undefined | null): string {
  if (!phone?.trim()) return "";
  let digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "";
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits.slice(-10);
}

export function normalizeLeadEmailNorm(email: string | undefined | null): string {
  if (!email?.trim()) return "";
  return email.trim().toLowerCase();
}

export function leadContactNormFields(input: {
  customerPhone?: string | null;
  customerEmail?: string | null;
}) {
  return {
    customerPhoneNorm: normalizeLeadPhoneNorm(input.customerPhone),
    customerEmailNorm: normalizeLeadEmailNorm(input.customerEmail),
  };
}

/** Patch only norm columns present in the partial contact update. */
export function leadContactNormPatch(input: {
  customerPhone?: string;
  customerEmail?: string;
}) {
  const data: {
    customerPhoneNorm?: string;
    customerEmailNorm?: string;
  } = {};
  if (input.customerPhone !== undefined) {
    data.customerPhoneNorm = normalizeLeadPhoneNorm(input.customerPhone);
  }
  if (input.customerEmail !== undefined) {
    data.customerEmailNorm = normalizeLeadEmailNorm(input.customerEmail);
  }
  return data;
}