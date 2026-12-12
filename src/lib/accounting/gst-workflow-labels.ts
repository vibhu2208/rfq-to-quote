/** User-facing labels for GST workflow configuration tokens (display only). */
export function formatGstWorkflowPaymentRule(rule: string): string {
  if (rule === "any_positive_payment_unlocks_conversion") {
    return "any recorded payment unlocks conversion";
  }
  return rule.replaceAll("_", " ");
}