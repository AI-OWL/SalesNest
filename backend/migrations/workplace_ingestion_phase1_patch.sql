-- Phase 1 patch: uniqueness, OAuth state persistence, event time index

CREATE UNIQUE INDEX IF NOT EXISTS uq_workplace_connections_org_provider
    ON workplace_connections (organization_id, provider);

CREATE TABLE IF NOT EXISTS workplace_oauth_states (
    state VARCHAR(128) PRIMARY KEY,
    payload JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_oauth_states_expires
    ON workplace_oauth_states (expires_at);
