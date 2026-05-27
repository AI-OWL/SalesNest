-- Phase 1 Workplace Ingestion schema

CREATE TABLE IF NOT EXISTS workplace_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connected_by_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL,
    provider VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'connected',
    credentials_encrypted TEXT NULL,
    scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    cursor_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_sync_at TIMESTAMPTZ NULL,
    last_error TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_connections_org ON workplace_connections (organization_id);
CREATE INDEX IF NOT EXISTS idx_workplace_connections_provider ON workplace_connections (provider);

CREATE TABLE IF NOT EXISTS workplace_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES workplace_connections(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    external_id VARCHAR(255) NOT NULL,
    thread_id VARCHAR(255) NULL,
    channel_id VARCHAR(255) NULL,
    channel_name VARCHAR(255) NULL,
    author_external_id VARCHAR(255) NULL,
    author_email VARCHAR(255) NULL,
    author_display_name VARCHAR(255) NULL,
    event_type VARCHAR(32) NOT NULL DEFAULT 'message',
    occurred_at TIMESTAMPTZ NOT NULL,
    body_text TEXT NULL,
    body_redacted TEXT NULL,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_workplace_events_connection_external UNIQUE (connection_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_workplace_events_org_occurred ON workplace_events (organization_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_workplace_events_org_thread ON workplace_events (organization_id, thread_id);
CREATE INDEX IF NOT EXISTS idx_workplace_events_org_author_email ON workplace_events (organization_id, author_email);
CREATE INDEX IF NOT EXISTS idx_workplace_events_channel ON workplace_events (channel_id);

CREATE TABLE IF NOT EXISTS workplace_ingestion_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES workplace_connections(id) ON DELETE CASCADE,
    initiated_by_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    mode VARCHAR(32) NOT NULL DEFAULT 'incremental',
    window_start TIMESTAMPTZ NULL,
    window_end TIMESTAMPTZ NULL,
    events_created INTEGER NOT NULL DEFAULT 0,
    events_updated INTEGER NOT NULL DEFAULT 0,
    retries_count INTEGER NOT NULL DEFAULT 0,
    error_detail TEXT NULL,
    intelligence_job_enqueued BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_ingestion_jobs_org ON workplace_ingestion_jobs (organization_id);
CREATE INDEX IF NOT EXISTS idx_workplace_ingestion_jobs_status ON workplace_ingestion_jobs (status);
CREATE INDEX IF NOT EXISTS idx_workplace_ingestion_jobs_connection ON workplace_ingestion_jobs (connection_id);

