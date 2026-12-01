-- Non-destructive: flag accounting ledger heads mis-imported as vendors.
ALTER TABLE "Vendor" ADD COLUMN IF NOT EXISTS "isLedgerHead" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Vendor_isLedgerHead_idx" ON "Vendor"("isLedgerHead");

CREATE INDEX IF NOT EXISTS "Vendor_active_isLedgerHead_idx" ON "Vendor"("active", "isLedgerHead");

-- Conservative backfill (names only; no deletes).
UPDATE "Vendor" SET "isLedgerHead" = true
WHERE "isLedgerHead" = false
  AND (
    upper(name) ~ '^POST OFFICE'
    OR upper(name) LIKE '%LATE DELIVERY%'
    OR upper(name) LIKE '%PAYMENT CHARGES%'
    OR upper(name) LIKE '%BANK CHARGES%'
    OR upper(name) LIKE '%ACCOUNTING CHARGES%'
    OR upper(name) LIKE '%ACCRUED%'
    OR upper(name) LIKE '%INTEREST ON%'
    OR upper(name) LIKE '% INTT%'
    OR upper(name) LIKE '%ROUND OFF%'
    OR upper(name) ~ '\m(CHARGES)\M$'
    OR upper(name) ~ '\m(IGST|CGST|SGST|GST)\s+(PAYABLE|INPUT|OUTPUT|RECEIVABLE)\M'
    OR upper(name) ~ '\m(DEPRECIATION|PROVISION|SUSPENSE|WAGES|SALARY)\M'
    OR upper(name) ~ '\mCASH\s+(IN HAND|BOOK|ACCOUNT)\M'
  );