import { describe, expect, it } from "vitest";
import {
  CLIENTS_TABLE_FIXED_COLUMNS_WIDTH_REM,
  CLIENTS_TABLE_MIN_FLEX_CLIENT_COLUMN_REM,
  CLIENTS_TABLE_MIN_WIDTH_REM,
  clientsListTableMinWidthClass,
  clientsTableMinWidthLeavesFlexRoom,
} from "@/lib/clients-list-table";

describe("clients list table layout", () => {
  it("reserves at least 12rem for the flexible Client column", () => {
    expect(
      clientsTableMinWidthLeavesFlexRoom(
        CLIENTS_TABLE_MIN_WIDTH_REM,
        CLIENTS_TABLE_FIXED_COLUMNS_WIDTH_REM,
        12
      )
    ).toBe(true);
    expect(
      CLIENTS_TABLE_MIN_WIDTH_REM - CLIENTS_TABLE_FIXED_COLUMNS_WIDTH_REM
    ).toBeGreaterThanOrEqual(12);
    expect(CLIENTS_TABLE_MIN_FLEX_CLIENT_COLUMN_REM).toBeGreaterThanOrEqual(12);
  });

  it("exports a min-width class matching CLIENTS_TABLE_MIN_WIDTH_REM", () => {
    expect(clientsListTableMinWidthClass).toBe(
      `min-w-[${CLIENTS_TABLE_MIN_WIDTH_REM}rem]`
    );
  });
});