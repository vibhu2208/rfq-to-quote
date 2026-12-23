ALTER TABLE "QuoteLineItem" ADD COLUMN "taxInclusive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProformaInvoiceLine" ADD COLUMN "taxInclusive" BOOLEAN NOT NULL DEFAULT false;
