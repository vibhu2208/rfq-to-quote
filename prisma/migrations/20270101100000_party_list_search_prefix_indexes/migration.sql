-- Additive: prefix-friendly indexes for GET /api/parties text search.
CREATE INDEX IF NOT EXISTS "Party_org_lower_legalName_prefix_idx"
  ON "Party" ("organisationId", (lower("legalName") text_pattern_ops));

CREATE INDEX IF NOT EXISTS "Party_org_lower_tradeName_prefix_idx"
  ON "Party" ("organisationId", (lower("tradeName") text_pattern_ops));

CREATE INDEX IF NOT EXISTS "Party_org_code_prefix_idx"
  ON "Party" ("organisationId", ("code" text_pattern_ops));

CREATE INDEX IF NOT EXISTS "Party_org_gstin_prefix_idx"
  ON "Party" ("organisationId", ("gstin" text_pattern_ops));