-- Additive indexes for catalog fingerprinting and client-related quote lookups.

CREATE INDEX IF NOT EXISTS "Product_active_updatedAt_idx" ON "Product"("active", "updatedAt");

CREATE INDEX IF NOT EXISTS "Quote_buyerCompany_idx" ON "Quote"("buyerCompany");

CREATE INDEX IF NOT EXISTS "Quote_buyerGstin_idx" ON "Quote"("buyerGstin");