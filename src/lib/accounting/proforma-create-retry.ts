import { AccountingError, isAccountingError } from "@/lib/accounting/errors";
import { isProformaGstNumberUniqueViolation } from "@/lib/accounting/proforma-number-violation";

export const PROFORMA_CREATE_MAX_ATTEMPTS = 3;

export const PROFORMA_NUMBER_COLLISION_USER_MESSAGE =
  "Could not assign a proforma number right now. Please try again in a moment.";

/** True when another attempt may succeed after a fresh transaction. */
export function isRetryableProformaNumberCollision(err: unknown): boolean {
  if (isProformaGstNumberUniqueViolation(err)) return true;
  return (
    isAccountingError(err) && err.code === "PROFORMA_NUMBER_COLLISION"
  );
}

/**
 * Retries the whole proforma create transaction on proforma number unique violations.
 * Postgres aborts the interactive transaction on the first failed INSERT, so retries
 * must start a new `prisma.$transaction`, not loop inside one.
 */
export async function withProformaNumberCollisionRetry<T>(
  attemptCreate: () => Promise<T>,
  maxAttempts: number = PROFORMA_CREATE_MAX_ATTEMPTS
): Promise<T> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await attemptCreate();
    } catch (err) {
      if (isAccountingError(err) && !isRetryableProformaNumberCollision(err)) {
        throw err;
      }
      if (!isRetryableProformaNumberCollision(err)) {
        throw err;
      }
      if (attempt < maxAttempts - 1) {
        continue;
      }
      throw new AccountingError(
        PROFORMA_NUMBER_COLLISION_USER_MESSAGE,
        "PROFORMA_NUMBER_COLLISION",
        409
      );
    }
  }
  throw new AccountingError(
    PROFORMA_NUMBER_COLLISION_USER_MESSAGE,
    "PROFORMA_NUMBER_COLLISION",
    409
  );
}