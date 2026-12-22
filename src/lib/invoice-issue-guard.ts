/** Client-side guards for issuing a tax invoice from the invoice detail actions. */

export function invoiceIsDuplicateDraft(
  status: string,
  issuedSiblingInvoice?: { id?: string | null } | null
): boolean {
  return status === "DRAFT" && Boolean(String(issuedSiblingInvoice?.id || "").trim());
}

export function invoiceIssueBlocked(input: {
  status: string;
  hasGstin: boolean;
  duplicateDraft: boolean;
}): boolean {
  return (
    input.status === "DRAFT" && (!input.hasGstin || input.duplicateDraft)
  );
}

export function invoiceIssueBlockTitle(input: {
  duplicateDraft: boolean;
  hasGstin: boolean;
}): string | undefined {
  if (input.duplicateDraft) {
    return "This proforma already has an issued tax invoice. Cancel this duplicate draft instead of issuing it.";
  }
  if (!input.hasGstin) {
    return "Add the client GSTIN before issuing the tax invoice.";
  }
  return undefined;
}