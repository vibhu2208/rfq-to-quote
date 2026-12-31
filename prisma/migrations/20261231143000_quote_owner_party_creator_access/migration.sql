-- Additive ownership fields for lead assignment and owner-scoped visibility.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accessVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "ownerUserId" TEXT;
CREATE INDEX IF NOT EXISTS "Quote_ownerUserId_idx" ON "Quote"("ownerUserId");

DO $$ BEGIN
  ALTER TABLE "Quote"
    ADD CONSTRAINT "Quote_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Party" ADD COLUMN IF NOT EXISTS "createdByUserId" TEXT;
CREATE INDEX IF NOT EXISTS "Party_createdByUserId_idx" ON "Party"("createdByUserId");

DO $$ BEGIN
  ALTER TABLE "Party"
    ADD CONSTRAINT "Party_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Quote owner from the linked lead assignee.
UPDATE "Quote" AS q
SET "ownerUserId" = r."assignedToUserId"
FROM "Rfq" AS r
WHERE q."rfqId" = r."id"
  AND q."ownerUserId" IS NULL
  AND r."assignedToUserId" IS NOT NULL;

-- Remaining quotes fall back to the DEFAULT org OWNER, then ADMIN, then earliest user.
UPDATE "Quote" AS q
SET "ownerUserId" = owner_user.id
FROM (
  SELECT u.id
  FROM "User" AS u
  JOIN "OrganisationMembership" AS m
    ON m."userId" = u.id AND m.status = 'ACTIVE'
  JOIN "MembershipRole" AS mr ON mr."membershipId" = m.id
  JOIN "Role" AS r ON r.id = mr."roleId"
  JOIN "Organisation" AS o ON o.id = m."organisationId" AND o.code = 'DEFAULT'
  WHERE r.code IN ('OWNER', 'ADMIN')
  ORDER BY CASE WHEN r.code = 'OWNER' THEN 0 ELSE 1 END, u."createdAt" ASC
  LIMIT 1
) AS owner_user
WHERE q."ownerUserId" IS NULL;

UPDATE "Quote" AS q
SET "ownerUserId" = earliest.id
FROM (
  SELECT id FROM "User" ORDER BY "createdAt" ASC LIMIT 1
) AS earliest
WHERE q."ownerUserId" IS NULL;

-- CRM permission catalog (idempotent).
INSERT INTO "Permission" ("id", "code", "description", "createdAt")
SELECT 'perm_' || replace(v.code, '.', '_'), v.code, v.description, CURRENT_TIMESTAMP
FROM (
  VALUES
    ('leads.view_all', 'View all leads in the organisation'),
    ('leads.assign', 'Assign or reassign leads'),
    ('quotes.view_all', 'View all quotes in the organisation'),
    ('proformas.view_all', 'View all proforma invoices'),
    ('invoices.view_all', 'View all tax invoices'),
    ('parties.view_all', 'View all clients'),
    ('telemarketing.view_all', 'View all telemarketing contacts'),
    ('telemarketing.assign', 'Assign telemarketing contacts and campaign recipients'),
    ('campaigns.view_all', 'View all campaigns'),
    ('users.manage', 'Invite and manage organisation users'),
    ('roles.manage', 'Change user roles'),
    ('assignment_rules.manage', 'Manage lead auto-assignment rules')
) AS v(code, description)
WHERE NOT EXISTS (
  SELECT 1 FROM "Permission" p WHERE p.code = v.code
);

-- System CRM roles per organisation.
INSERT INTO "Role" ("id", "organisationId", "code", "name", "description", "system", "createdAt", "updatedAt")
SELECT
  'role_' || o.id || '_' || v.code,
  o.id,
  v.code,
  v.name,
  v.description,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Organisation" o
CROSS JOIN (
  VALUES
    ('OWNER', 'Owner', 'Sees everything, assigns leads, manages users and roles'),
    ('MANAGER', 'Manager', 'Sees everything and can assign leads'),
    ('SALES_REP', 'Sales Rep', 'Sees only owned leads, quotes, and downstream documents')
) AS v(code, name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM "Role" r
  WHERE r."organisationId" = o.id AND r.code = v.code
);

-- OWNER gets every CRM permission.
INSERT INTO "RolePermission" ("roleId", "permissionId", "effect")
SELECT r.id, p.id, 'ALLOW'
FROM "Role" r
JOIN "Permission" p ON p.code IN (
  'leads.view_all', 'leads.assign', 'quotes.view_all', 'proformas.view_all',
  'invoices.view_all', 'parties.view_all', 'telemarketing.view_all',
  'telemarketing.assign', 'campaigns.view_all', 'users.manage', 'roles.manage',
  'assignment_rules.manage'
)
WHERE r.code = 'OWNER'
  AND NOT EXISTS (
    SELECT 1 FROM "RolePermission" rp
    WHERE rp."roleId" = r.id AND rp."permissionId" = p.id
  );

-- MANAGER sees everything and can assign; cannot manage users or roles.
INSERT INTO "RolePermission" ("roleId", "permissionId", "effect")
SELECT r.id, p.id, 'ALLOW'
FROM "Role" r
JOIN "Permission" p ON p.code IN (
  'leads.view_all', 'leads.assign', 'quotes.view_all', 'proformas.view_all',
  'invoices.view_all', 'parties.view_all', 'telemarketing.view_all',
  'telemarketing.assign', 'campaigns.view_all', 'assignment_rules.manage'
)
WHERE r.code = 'MANAGER'
  AND NOT EXISTS (
    SELECT 1 FROM "RolePermission" rp
    WHERE rp."roleId" = r.id AND rp."permissionId" = p.id
  );

-- Existing ADMIN memberships also receive OWNER so current admins keep full visibility.
INSERT INTO "MembershipRole" ("membershipId", "roleId", "assignedAt")
SELECT m.id, owner_role.id, CURRENT_TIMESTAMP
FROM "OrganisationMembership" m
JOIN "MembershipRole" mr ON mr."membershipId" = m.id
JOIN "Role" admin_role ON admin_role.id = mr."roleId" AND admin_role.code = 'ADMIN'
JOIN "Role" owner_role
  ON owner_role."organisationId" = m."organisationId" AND owner_role.code = 'OWNER'
WHERE NOT EXISTS (
  SELECT 1 FROM "MembershipRole" existing
  WHERE existing."membershipId" = m.id AND existing."roleId" = owner_role.id
);

-- If an organisation still has no OWNER, attach the earliest user.
INSERT INTO "OrganisationMembership" ("id", "organisationId", "userId", "status", "joinedAt", "createdAt", "updatedAt")
SELECT
  'mem_owner_' || o.id,
  o.id,
  earliest.id,
  'ACTIVE',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Organisation" o
CROSS JOIN (
  SELECT id FROM "User" ORDER BY "createdAt" ASC LIMIT 1
) earliest
WHERE NOT EXISTS (
  SELECT 1
  FROM "OrganisationMembership" m
  JOIN "MembershipRole" mr ON mr."membershipId" = m.id
  JOIN "Role" r ON r.id = mr."roleId"
  WHERE m."organisationId" = o.id AND r.code = 'OWNER'
)
AND NOT EXISTS (
  SELECT 1 FROM "OrganisationMembership" m
  WHERE m."organisationId" = o.id AND m."userId" = earliest.id
);

INSERT INTO "MembershipRole" ("membershipId", "roleId", "assignedAt")
SELECT m.id, r.id, CURRENT_TIMESTAMP
FROM "Organisation" o
JOIN "Role" r ON r."organisationId" = o.id AND r.code = 'OWNER'
JOIN "OrganisationMembership" m ON m."organisationId" = o.id
JOIN (
  SELECT id FROM "User" ORDER BY "createdAt" ASC LIMIT 1
) earliest ON earliest.id = m."userId"
WHERE NOT EXISTS (
  SELECT 1
  FROM "OrganisationMembership" m2
  JOIN "MembershipRole" mr2 ON mr2."membershipId" = m2.id
  JOIN "Role" r2 ON r2.id = mr2."roleId"
  WHERE m2."organisationId" = o.id AND r2.code = 'OWNER'
)
AND NOT EXISTS (
  SELECT 1 FROM "MembershipRole" existing
  WHERE existing."membershipId" = m.id AND existing."roleId" = r.id
);
