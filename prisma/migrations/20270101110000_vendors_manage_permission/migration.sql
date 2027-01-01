-- Additive: vendor catalog / mapping admin permission for OWNER and MANAGER.
INSERT INTO "Permission" ("id", "code", "description", "createdAt")
SELECT
  'perm_' || md5('vendors.manage'),
  'vendors.manage',
  'Manage vendor category mapping and admin taxonomy',
  CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM "Permission" p WHERE p.code = 'vendors.manage'
);

INSERT INTO "RolePermission" ("roleId", "permissionId", "effect")
SELECT r.id, p.id, 'ALLOW'
FROM "Role" r
JOIN "Permission" p ON p.code = 'vendors.manage'
WHERE r.code IN ('OWNER', 'MANAGER')
  AND NOT EXISTS (
    SELECT 1 FROM "RolePermission" rp
    WHERE rp."roleId" = r.id AND rp."permissionId" = p.id
  );