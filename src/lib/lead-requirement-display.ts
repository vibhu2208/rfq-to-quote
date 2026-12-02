/** Strip the default API prefix when comparing subject to raw requirement text. */
function leadSubjectCore(subject: string): string {
  return subject.replace(/^Lead:\s*/i, "").trim();
}

/**
 * Whether the lead drawer should show the subject above the requirement textarea.
 * Hides duplicate lines when the subject equals (or prefixes) the raw requirement.
 */
export function shouldShowLeadRequirementSubject(
  subject: string | null | undefined,
  rawText: string | null | undefined
): boolean {
  const sub = subject?.trim() ?? "";
  if (!sub) return false;
  const raw = rawText?.trim() ?? "";
  if (!raw) return true;
  if (sub === raw) return false;
  const core = leadSubjectCore(sub);
  if (core === raw) return false;
  if (raw.startsWith(core) && /^Lead:\s*/i.test(sub)) return false;
  return true;
}