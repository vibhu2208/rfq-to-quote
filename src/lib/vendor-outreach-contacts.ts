export type RecoreContact = {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  isPrimary?: boolean;
};

function normalizeName(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

function normalizePhoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function mergeField(
  kept: string | undefined | null,
  dup: string | undefined | null
): string {
  const a = (kept ?? "").trim();
  if (a) return a;
  return (dup ?? "").trim();
}

function contactsAreDuplicates(a: RecoreContact, b: RecoreContact): boolean {
  const nameA = normalizeName(a.name);
  const nameB = normalizeName(b.name);
  const emailA = normalizeEmail(a.email);
  const emailB = normalizeEmail(b.email);
  const phoneA = normalizePhoneKey(a.phone);
  const phoneB = normalizePhoneKey(b.phone);

  if (nameA === nameB && emailA === emailB && phoneA === phoneB) {
    return Boolean(nameA || emailA || phoneA);
  }

  if (emailA && emailB && emailA === emailB) {
    if (nameA === nameB || !nameA || !nameB) return true;
  }

  if (nameA && nameB && nameA === nameB && phoneA && phoneB && phoneA === phoneB) {
    if (!emailA || !emailB || emailA === emailB) return true;
  }

  return false;
}

function mergeIntoKept<T extends RecoreContact>(kept: T, dup: T): T {
  return {
    ...kept,
    name: mergeField(kept.name, dup.name),
    email: mergeField(kept.email, dup.email),
    phone: mergeField(kept.phone, dup.phone),
    role: mergeField(kept.role, dup.role),
    isPrimary: Boolean(kept.isPrimary || dup.isPrimary),
  };
}

export function dedupeRecoreContacts<T extends RecoreContact>(
  contacts: T[]
): { contacts: T[]; aliasIdToKeptId: Map<string, string> } {
  const kept: T[] = [];
  const aliasIdToKeptId = new Map<string, string>();

  for (const contact of contacts) {
    const matchIndex = kept.findIndex((row) => contactsAreDuplicates(row, contact));
    if (matchIndex < 0) {
      kept.push({ ...contact });
      continue;
    }
    const prior = kept[matchIndex];
    kept[matchIndex] = mergeIntoKept(prior, contact);
    aliasIdToKeptId.set(contact.id, prior.id);
  }

  return { contacts: kept, aliasIdToKeptId };
}

export function resolveRecoreContactIds(
  contactIds: string[],
  aliasIdToKeptId: Map<string, string>
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of contactIds) {
    const resolved = aliasIdToKeptId.get(id) ?? id;
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    out.push(resolved);
  }
  return out;
}

export function formatRecoreGreeting(
  recipients: Array<{ name?: string | null }>,
  fallbackVendorName: string
): string {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const recipient of recipients) {
    const trimmed = recipient.name?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(trimmed);
  }
  if (names.length > 0) return names.join(", ");
  return fallbackVendorName;
}