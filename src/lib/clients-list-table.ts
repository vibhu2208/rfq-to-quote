/**
 * Layout constants for the /clients list table (`table-fixed` + fixed col widths).
 * Keep {@link CLIENTS_TABLE_MIN_WIDTH_REM} greater than fixed columns so the flexible Client column
 * cannot collapse to 0px on narrow viewports or high zoom.
 */

/** Sum of all `<col>` widths except the flexible Client column (rem). */
export const CLIENTS_TABLE_FIXED_COLUMNS_WIDTH_REM = 55;

/** Minimum readable width reserved for the flexible Client column (rem). */
export const CLIENTS_TABLE_MIN_FLEX_CLIENT_COLUMN_REM = 13;

/** Minimum total table width (rem); used as Tailwind `min-w-[…]` on the table. */
export const CLIENTS_TABLE_MIN_WIDTH_REM =
  CLIENTS_TABLE_FIXED_COLUMNS_WIDTH_REM + CLIENTS_TABLE_MIN_FLEX_CLIENT_COLUMN_REM;

/**
 * Tailwind class for the clients list table minimum width.
 * Must stay in sync with {@link CLIENTS_TABLE_MIN_WIDTH_REM} (literal for Tailwind scan).
 */
export const clientsListTableMinWidthClass = "min-w-[68rem]" as const;

/**
 * Asserts the table min width leaves at least `minFlexRem` for the Client column.
 */
export function clientsTableMinWidthLeavesFlexRoom(
  minTableWidthRem: number,
  fixedColumnsWidthRem: number,
  minFlexRem: number
): boolean {
  return minTableWidthRem - fixedColumnsWidthRem >= minFlexRem;
}