-- Speed up nextQuoteNumber() prefix scan on quote creation.

CREATE INDEX IF NOT EXISTS "Quote_quoteNumber_idx" ON "Quote"("quoteNumber");