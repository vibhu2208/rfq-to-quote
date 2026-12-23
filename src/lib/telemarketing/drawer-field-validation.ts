import { validateContactNameInput } from "@/lib/telemarketing/validation";

/** Client-side validation before PATCHing the drawer contact name field. */
export function telemarketingDrawerNameFieldValidation(raw: string) {
  return validateContactNameInput(raw);
}