-- Migration: RBAC tables + role normalization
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
-- Note: Uses (role, permission_key) as composite primary key
CREATE TABLE IF NOT EXISTS rbac_role_permissions (
    role VARCHAR(30) NOT NULL,
    permission_key VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (role, permission_key)
);

-- 3. Normalize existing roles (standardize on 'owner' not 'superadmin')
UPDATE profiles SET role = 'salesrep' WHERE role = 'rep';
UPDATE profiles SET role = 'owner' WHERE role = 'superadmin';

-- Also migrate any existing permission rows from superadmin to owner
UPDATE rbac_role_permissions SET role = 'owner' WHERE role = 'superadmin';

-- 4. Update CHECK constraint on profiles.role (if one exists)
-- Drop old constraint if it exists, then add new one.
DO $$
BEGIN
    -- Try to drop any existing check constraint on role
    BEGIN
        ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
    EXCEPTION WHEN OTHERS THEN
        NULL;
    END;
    -- Add new constraint with canonical role values
    ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
        CHECK (role IN ('owner', 'admin', 'manager', 'salesrep'));
END $$;

-- 5. Seed default permissions (using 'owner' not 'superadmin')
-- Owner permissions (full access)
INSERT INTO rbac_role_permissions (role, permission_key) VALUES
    ('owner', 'admin_panel'),
    ('owner', 'manage_users'),
    ('owner', 'manage_roles'),
    ('owner', 'view_audit_logs'),
    ('owner', 'manage_hatch'),
    ('owner', 'manage_teams'),
    -- Admin permissions (most access, no role management)
    ('admin', 'admin_panel'),
    ('admin', 'manage_users'),
    ('admin', 'view_audit_logs'),
    ('admin', 'manage_hatch'),
    ('admin', 'manage_teams'),
    -- Manager permissions (team-level access)
    ('manager', 'view_team_dashboard'),
    ('manager', 'manage_team_members'),
    ('manager', 'view_team_members'),
    -- Salesrep permissions (minimal)
    ('salesrep', 'view_own_data')
ON CONFLICT (role, permission_key) DO NOTHING;
