-- Drawer convert: persist weighted catalog suggestions (separate from productSelections).
ALTER TABLE "Rfq" ADD COLUMN IF NOT EXISTS "convertSuggestionSnapshot" JSONB;