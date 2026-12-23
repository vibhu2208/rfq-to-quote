import type { PrismaClient } from "@prisma/client";
import { normalizePhone } from "@/lib/telemarketing/import";

/** Normalized key for telemarketing phone deduplication (import CSV rules + digit fallback). */
export function telemarketingPhoneDedupKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const normalized = normalizePhone(trimmed);
  if (normalized) return normalized;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function telemarketingDuplicatePhoneMessage(existingName: string): string {
  const label = existingName.trim() || "Unnamed contact";
  return `Phone number already in use by ${label}`;
}

export async function findTelemarketingContactWithPhoneKey(
  db: Pick<PrismaClient, "telemarketingContact">,
  phoneRaw: string,
  opts?: { excludeIds?: string[] }
): Promise<{ id: string; name: string } | null> {
  const key = telemarketingPhoneDedupKey(phoneRaw);
  if (!key) return null;

  const contacts = await db.telemarketingContact.findMany({
    where: {
      archivedAt: null,
      phone: { not: "" },
      ...(opts?.excludeIds?.length ? { id: { notIn: opts.excludeIds } } : {}),
    },
    select: { id: true, name: true, phone: true },
  });

  for (const contact of contacts) {
    if (telemarketingPhoneDedupKey(contact.phone) === key) {
      return { id: contact.id, name: contact.name };
    }
  }
  return null;
}