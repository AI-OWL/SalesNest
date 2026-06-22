-- Unified call sessions — live ingest → post-call analysis → rep review → admin release

DO $$ BEGIN
    CREATE TYPE session_state_enum AS ENUM (
        'LIVE',
        'PROCESSING',
        'PENDING_REP_REVIEW',
        'RELEASED_TO_ADMIN'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS unified_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    sales_rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    client_name VARCHAR(255),
    channel VARCHAR(50) NOT NULL,
    provider VARCHAR(50),
    state session_state_enum NOT NULL DEFAULT 'PROCESSING',
    raw_transcript JSONB NOT NULL DEFAULT '[]',
    corrected_transcript JSONB NOT NULL DEFAULT '[]',
    transcript_corrections JSONB NOT NULL DEFAULT '[]',
    ai_analysis JSONB,
    tactical_corrections JSONB NOT NULL DEFAULT '[]',
    rep_feedback TEXT,
    meeting_url TEXT,
    external_meeting_id VARCHAR(512),
    recall_bot_id VARCHAR(128),
    gateway_session_key VARCHAR(128),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    released_at TIMESTAMPTZ,
    released_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    processing_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unified_sessions_rep_state
    ON unified_sessions (sales_rep_id, state, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_sessions_org_state
    ON unified_sessions (organization_id, state, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unified_sessions_gateway_key
    ON unified_sessions (gateway_session_key)
    WHERE gateway_session_key IS NOT NULL;
