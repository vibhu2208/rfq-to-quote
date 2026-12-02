export type LeadPatchActivityInput = {
  customerPhone?: string;
  customerEmail?: string;
  rawText?: string;
};

export function leadPatchActivityTitles(
  before: {
    customerPhone?: string | null;
    customerEmail?: string | null;
    rawText?: string | null;
  },
  patch: LeadPatchActivityInput
): string[] {
  const titles: string[] = [];
  if (
    patch.customerPhone !== undefined &&
    String(patch.customerPhone).trim() !== String(before.customerPhone || "").trim()
  ) {
    titles.push("Phone updated");
  }
  if (
    patch.customerEmail !== undefined &&
    String(patch.customerEmail).trim() !== String(before.customerEmail || "").trim()
  ) {
    titles.push("Email updated");
  }
  if (
    patch.rawText !== undefined &&
    String(patch.rawText) !== String(before.rawText || "")
  ) {
    titles.push("Requirement updated");
  }
  return titles;
}