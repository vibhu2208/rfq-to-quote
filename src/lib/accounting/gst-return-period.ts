/** GST return filing period in `YYYY-MM` with month `01`–`12`. */
export const GST_RETURN_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const GST_RETURN_PERIOD_ERROR_MESSAGE =
  "Return period must be YYYY-MM with a valid month (01–12).";

export function isValidGstReturnPeriod(period: string): boolean {
  return GST_RETURN_PERIOD_PATTERN.test(period);
}