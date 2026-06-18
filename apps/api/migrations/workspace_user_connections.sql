    -- Per-rep workspace OAuth connections (Gmail, Slack, etc.) — separate from org-level admin connections.
    -- Run after workspace_integrations.sql.

    CREATE TABLE IF NOT EXISTS workspace_user_connections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        provider VARCHAR(50) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'disconnected',
        credentials_encrypted TEXT,
        last_sync_at TIMESTAMPTZ,
        last_sync_status VARCHAR(20),
        last_sync_error TEXT,
        metadata JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT workspace_user_connections_profile_provider_unique UNIQUE (profile_id, provider)
    );

    CREATE INDEX IF NOT EXISTS idx_workspace_user_connections_org
        ON workspace_user_connections (organization_id);

    CREATE INDEX IF NOT EXISTS idx_workspace_user_connections_profile
        ON workspace_user_connections (profile_id);
