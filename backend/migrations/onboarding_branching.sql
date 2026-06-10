-- Onboarding Branching Migration
-- Adds support for Individual/Team/Organization onboarding paths

-- Profiles: add branching columns
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) DEFAULT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_path VARCHAR(20) DEFAULT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_data JSONB DEFAULT NULL;

-- Organizations: add team onboarding columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS what_selling TEXT DEFAULT NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS team_size INTEGER DEFAULT NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS lead_acquisition_methods JSONB DEFAULT '[]'::jsonb;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS team_comparison_enabled BOOLEAN DEFAULT TRUE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS hatch_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS connection_method VARCHAR(20) DEFAULT NULL;

-- team_invitations table
CREATE TABLE IF NOT EXISTS team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invited_by_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'rep',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    invite_token VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_invitation_role CHECK (role IN ('rep', 'salesrep', 'manager')),
    CONSTRAINT chk_invitation_status CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled'))
);
CREATE INDEX IF NOT EXISTS idx_team_invitations_org ON team_invitations(organization_id);
CREATE INDEX IF NOT EXISTS idx_team_invitations_email ON team_invitations(email);
CREATE INDEX IF NOT EXISTS idx_team_invitations_token ON team_invitations(invite_token);
CREATE INDEX IF NOT EXISTS idx_team_invitations_status ON team_invitations(status);
