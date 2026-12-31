-- Additive: list filters and owner-scope joins
CREATE INDEX IF NOT EXISTS "Rfq_archivedAt_leadStage_idx" ON "Rfq" ("archivedAt", "leadStage");
CREATE INDEX IF NOT EXISTS "Rfq_archivedAt_intakeKind_idx" ON "Rfq" ("archivedAt", "intakeKind");
CREATE INDEX IF NOT EXISTS "Rfq_archivedAt_assignedToUserId_idx" ON "Rfq" ("archivedAt", "assignedToUserId");
CREATE INDEX IF NOT EXISTS "Rfq_partyId_assignedToUserId_idx" ON "Rfq" ("partyId", "assignedToUserId");