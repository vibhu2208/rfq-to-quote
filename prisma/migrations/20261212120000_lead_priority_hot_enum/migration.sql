-- Ensure HOT exists on LeadPriority (additive; no-op when already present).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'LeadPriority') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = 'LeadPriority' AND e.enumlabel = 'HOT'
    ) THEN
      ALTER TYPE "LeadPriority" ADD VALUE 'HOT';
    END IF;
  END IF;
END $$;