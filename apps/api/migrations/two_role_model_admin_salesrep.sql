-- Two-role model: admin | salesrep
-- Run in Supabase SQL editor, or use:
--   cd apps/api && PYTHONPATH=. python scripts/migrate_roles_to_admin_salesrep.py --apply

-- 1. Normalize profile roles
UPDATE profiles SET role = 'admin' WHERE lower(trim(role)) IN ('owner', 'manager', 'superadmin');
UPDATE profiles SET role = 'salesrep' WHERE lower(trim(role)) = 'rep';
UPDATE profiles SET role = 'admin', updated_at = NOW()
WHERE lower(trim(email)) LIKE 'test%' OR lower(trim(full_name)) LIKE 'test%';

-- 2. Pending invitations / invite links
UPDATE team_invitations SET role = 'admin' WHERE lower(trim(role)) IN ('owner', 'manager');
UPDATE team_invitations SET role = 'salesrep' WHERE lower(trim(role)) = 'rep';

UPDATE team_invite_links SET role = 'admin' WHERE lower(trim(role)) IN ('owner', 'manager');
UPDATE team_invite_links SET role = 'salesrep' WHERE lower(trim(role)) = 'rep';

-- 3. RBAC matrix — fold owner/manager into admin, drop legacy role rows
INSERT INTO rbac_role_permissions (role, permission_key)
SELECT 'admin', permission_key
FROM rbac_role_permissions
WHERE role IN ('owner', 'manager', 'superadmin', 'admin')
ON CONFLICT (role, permission_key) DO NOTHING;

DELETE FROM rbac_role_permissions WHERE role IN ('owner', 'manager', 'superadmin');

INSERT INTO rbac_role_permissions (role, permission_key) VALUES
  ('salesrep', 'view_own_data')
ON CONFLICT (role, permission_key) DO NOTHING;

-- 4. CHECK constraints
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'salesrep'));

ALTER TABLE team_invitations DROP CONSTRAINT IF EXISTS chk_invitation_role;
ALTER TABLE team_invitations ADD CONSTRAINT chk_invitation_role
  CHECK (role IN ('admin', 'salesrep'));
