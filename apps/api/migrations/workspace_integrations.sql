-- Flow B: workspace integrations (Google Drive first; Slack/Gmail follow same tables)
-- Run against Supabase/Postgres after review.

-- ---------------------------------------------------------------------------
-- Connections (one row per org per provider)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    connection_kind VARCHAR(20) NOT NULL DEFAULT 'workspace',
    status VARCHAR(20) NOT NULL DEFAULT 'disconnected',
    credentials_encrypted TEXT,
    watch_enabled BOOLEAN NOT NULL DEFAULT false,
    sync_mode VARCHAR(20) NOT NULL DEFAULT 'pull',
    sync_cursor JSONB DEFAULT '{}',
    webhook_cursor JSONB DEFAULT '{}',
    webhook_secret VARCHAR(128),
    mcp_server_id VARCHAR(64),
    last_sync_at TIMESTAMPTZ,
    last_sync_status VARCHAR(20),
    last_sync_error TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT workspace_connections_org_provider_unique UNIQUE (organization_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_workspace_connections_watch
    ON workspace_connections (watch_enabled, status)
    WHERE watch_enabled = true AND status = 'connected';

-- ---------------------------------------------------------------------------
-- Sync runs (heartbeat / manual / webhook-triggered jobs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_sync_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id UUID NOT NULL REFERENCES workspace_connections(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    trigger VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    mode VARCHAR(20) NOT NULL DEFAULT 'pull',
    status VARCHAR(20) NOT NULL DEFAULT 'running',
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    events_ingested INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    cursor_before JSONB DEFAULT '{}',
    cursor_after JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_workspace_sync_runs_connection_started
    ON workspace_sync_runs (connection_id, started_at DESC);

-- ---------------------------------------------------------------------------
-- Normalized ingest events (idempotent on provider + external_id)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_ingest_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES workspace_connections(id) ON DELETE CASCADE,
    sync_run_id UUID REFERENCES workspace_sync_runs(id) ON DELETE SET NULL,
    provider VARCHAR(50) NOT NULL,
    external_id VARCHAR(512) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMPTZ,
    actor_email VARCHAR(320),
    subject_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    snippet TEXT,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT workspace_ingest_events_external_unique UNIQUE (connection_id, provider, external_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_ingest_events_org_created
    ON workspace_ingest_events (organization_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Document chunks (Drive / Notion files after chunking pipeline)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES workspace_connections(id) ON DELETE CASCADE,
    external_file_id VARCHAR(512) NOT NULL,
    chunk_index INTEGER NOT NULL,
    content_text TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT workspace_document_chunks_unique UNIQUE (connection_id, external_file_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_workspace_document_chunks_org_file
    ON workspace_document_chunks (organization_id, external_file_id);

-- ---------------------------------------------------------------------------
-- Per-org MCP tool visibility (tool registry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS org_mcp_tool_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    tool_id VARCHAR(128) NOT NULL,
    connector_provider VARCHAR(50) NOT NULL,
    mcp_server_id VARCHAR(64) NOT NULL,
    display_name VARCHAR(256) NOT NULL,
    description TEXT,
    enabled BOOLEAN NOT NULL DEFAULT true,
    visibility_roles JSONB NOT NULL DEFAULT '["manager","admin"]',
    config JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT org_mcp_tool_registry_org_tool_unique UNIQUE (organization_id, tool_id)
);

-- ---------------------------------------------------------------------------
-- Agent memory (short-term session + long-term org/profile context)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_memory_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    memory_kind VARCHAR(20) NOT NULL,
    memory_key VARCHAR(256) NOT NULL,
    content JSONB NOT NULL DEFAULT '{}',
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT agent_memory_entries_unique UNIQUE (organization_id, profile_id, memory_kind, memory_key)
);

CREATE INDEX IF NOT EXISTS idx_agent_memory_expires
    ON agent_memory_entries (expires_at)
    WHERE expires_at IS NOT NULL;
