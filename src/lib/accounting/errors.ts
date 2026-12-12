export class AccountingError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code = "ACCOUNTING_ERROR",
    status = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AccountingError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isAccountingError(err: unknown): err is AccountingError {
  return err instanceof AccountingError;
}
