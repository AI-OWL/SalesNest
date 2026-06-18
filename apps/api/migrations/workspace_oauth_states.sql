-- OAuth 2.1 PKCE state persistence (replaces in-memory CSRF store).
-- Run after workspace_integrations.sql.

CREATE TABLE IF NOT EXISTS workspace_oauth_states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_token VARCHAR(128) NOT NULL UNIQUE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    code_verifier VARCHAR(128) NOT NULL,
    redirect_uri TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_oauth_states_expires
    ON workspace_oauth_states (expires_at)
    WHERE consumed_at IS NULL;
