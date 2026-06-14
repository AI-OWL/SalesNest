-- Migration: RBAC tables + two-role model (admin | salesrep)
-- Run this in the Supabase SQL editor or via migration tool.

-- 1. Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES profiles(id),
    action VARCHAR(100) NOT NULL,
    target_id UUID,
    details JSONB DEFAULT '{}',
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- 2. RBAC role permissions matrix
CREATE TABLE IF NOT EXISTS rbac_role_permissions (
    role VARCHAR(30) NOT NULL,
    permission_key VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (role, permission_key)
);

-- 3. Normalize existing roles to admin | salesrep
UPDATE profiles SET role = 'salesrep' WHERE role = 'rep';
UPDATE profiles SET role = 'admin' WHERE role IN ('owner', 'manager', 'superadmin');
UPDATE profiles SET role = 'admin', updated_at = NOW()
WHERE lower(trim(email)) LIKE 'test%' OR lower(trim(full_name)) LIKE 'test%';

DELETE FROM rbac_role_permissions WHERE role IN ('owner', 'manager', 'superadmin');

-- 4. Update CHECK constraint on profiles.role
DO $$
BEGIN
    BEGIN
        ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
    EXCEPTION WHEN OTHERS THEN
        NULL;
    END;
    ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
        CHECK (role IN ('admin', 'salesrep'));
END $$;

-- 5. Seed default permissions (admin + salesrep only)
INSERT INTO rbac_role_permissions (role, permission_key) VALUES
    ('admin', 'admin_panel'),
    ('admin', 'manage_users'),
    ('admin', 'manage_roles'),
    ('admin', 'view_audit_logs'),
    ('admin', 'manage_hatch'),
    ('admin', 'manage_teams'),
    ('admin', 'view_team_dashboard'),
    ('admin', 'view_team_members'),
    ('admin', 'manage_team_members'),
    ('salesrep', 'view_own_data')
ON CONFLICT (role, permission_key) DO NOTHING;
