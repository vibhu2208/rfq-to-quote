-- How the quote was created: lead channel, manual entry, or import.
DO $$ BEGIN
  CREATE TYPE "QuoteSource" AS ENUM (
    'MANUAL_ENTRY',
    'WHATSAPP',
    'EMAIL',
    'WEB_FORM',
    'MARKETPLACE',
    'MANUAL',
    'REFERRAL',
    'IMPORT',
    'API',
    'OTHER'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "source" "QuoteSource" NOT NULL DEFAULT 'MANUAL_ENTRY';

UPDATE "Quote" AS q
SET "source" = r."channel"::text::"QuoteSource"
FROM "Rfq" AS r
WHERE q."rfqId" = r."id";
