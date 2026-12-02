-- Additive: normalized contact fields for fast lead duplicate lookup.
ALTER TABLE "Rfq" ADD COLUMN IF NOT EXISTS "customerPhoneNorm" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Rfq" ADD COLUMN IF NOT EXISTS "customerEmailNorm" TEXT NOT NULL DEFAULT '';

UPDATE "Rfq"
SET
  "customerPhoneNorm" = RIGHT(REGEXP_REPLACE("customerPhone", '\D', '', 'g'), 10)
WHERE LENGTH(REGEXP_REPLACE("customerPhone", '\D', '', 'g')) >= 7;

UPDATE "Rfq"
SET "customerEmailNorm" = LOWER(TRIM("customerEmail"))
WHERE TRIM("customerEmail") <> '';

CREATE INDEX IF NOT EXISTS "Rfq_customerPhoneNorm_idx" ON "Rfq" ("customerPhoneNorm");
CREATE INDEX IF NOT EXISTS "Rfq_customerEmailNorm_idx" ON "Rfq" ("customerEmailNorm");