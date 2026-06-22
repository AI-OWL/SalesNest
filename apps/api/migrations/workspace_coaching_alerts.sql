-- Workspace coaching intelligence: persistent alerts + identity links

CREATE TABLE IF NOT EXISTS workspace_coaching_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    severity VARCHAR(16) NOT NULL DEFAULT 'medium',
    attention_type VARCHAR(32) NOT NULL DEFAULT 'needs_training',
    pattern_key VARCHAR(128) NOT NULL,
    title VARCHAR(512) NOT NULL,
    summary TEXT,
    suggested_focus TEXT,
    signal_count INTEGER NOT NULL DEFAULT 0,
    evidence JSONB NOT NULL DEFAULT '[]',
    affected_profile_ids JSONB NOT NULL DEFAULT '[]',
    providers JSONB NOT NULL DEFAULT '[]',
    cluster_data JSONB NOT NULL DEFAULT '{}',
    sync_run_id UUID REFERENCES workspace_sync_runs(id) ON DELETE SET NULL,
    connection_id UUID REFERENCES workspace_connections(id) ON DELETE SET NULL,
    course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    generation_job_id UUID,
    reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    dismissed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_coaching_alerts_org_status
    ON workspace_coaching_alerts (organization_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_identity_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    external_user_id VARCHAR(256) NOT NULL,
    profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    display_name VARCHAR(256),
    email VARCHAR(320),
    metadata JSONB NOT NULL DEFAULT '{}',
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT workspace_identity_links_unique UNIQUE (organization_id, provider, external_user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_identity_links_org_profile
    ON workspace_identity_links (organization_id, profile_id)
    WHERE profile_id IS NOT NULL;
