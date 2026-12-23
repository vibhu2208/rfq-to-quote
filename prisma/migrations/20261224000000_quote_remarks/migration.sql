-- Team-only remarks on a quote; never shown to the buyer.
ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "remarks" TEXT NOT NULL DEFAULT '';
