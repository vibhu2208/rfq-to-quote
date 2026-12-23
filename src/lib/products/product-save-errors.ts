export type ProductSaveErrorMapping = {
  /** Inline under Product code (duplicate / conflict). */
  code?: string;
  /** Banner inside the product dialog. */
  banner?: string;
};

function flattenZodErrorMessage(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const fieldErrors = (error as { fieldErrors?: Record<string, string[]> }).fieldErrors;
  if (fieldErrors && typeof fieldErrors === "object") {
    const first = Object.values(fieldErrors)
      .flat()
      .find((m) => typeof m === "string" && m.trim());
    if (first) return first;
  }
  const formErrors = (error as { formErrors?: string[] }).formErrors;
  if (Array.isArray(formErrors) && formErrors[0]) return formErrors[0];
  return null;
}

export function mapProductSaveApiError(
  status: number,
  body: unknown
): ProductSaveErrorMapping {
  const errorField =
    body && typeof body === "object" && "error" in body
      ? (body as { error?: unknown }).error
      : undefined;

  if (status === 409) {
    const message =
      typeof errorField === "string" && errorField.trim()
        ? errorField
        : "Product code already exists";
    if (/code already exists/i.test(message)) {
      return { code: message };
    }
    return { banner: message };
  }

  if (typeof errorField === "string" && errorField.trim()) {
    return { banner: errorField };
  }

  const zodMessage = flattenZodErrorMessage(errorField);
  if (zodMessage) return { banner: zodMessage };

  return { banner: "Save failed" };
}