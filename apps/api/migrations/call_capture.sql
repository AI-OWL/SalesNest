-- Call Capture: rep call-recording connections, captured calls/transcripts, and the
-- unified live → processing → review → release session state machine.
-- Without this migration, every /api/call-capture/* route that touches these tables
-- fails with: relation "..." does not exist.

CREATE TABLE IF NOT EXISTS call_capture_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'disconnected',
    connection_kind VARCHAR(32) NOT NULL DEFAULT 'oauth',
    bot_status VARCHAR(32) NOT NULL DEFAULT 'inactive',
    credentials_encrypted TEXT,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_call_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT call_capture_connections_unique UNIQUE (organization_id, profile_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_call_capture_connections_org
    ON call_capture_connections (organization_id);

CREATE INDEX IF NOT EXISTS idx_call_capture_connections_profile
    ON call_capture_connections (profile_id);

CREATE TABLE IF NOT EXISTS call_capture_oauth_states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_token VARCHAR(128) NOT NULL UNIQUE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    code_verifier VARCHAR(256) NOT NULL,
    redirect_uri TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_capture_oauth_states_profile
    ON call_capture_oauth_states (profile_id);

CREATE TABLE IF NOT EXISTS captured_calls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    external_meeting_id VARCHAR(512),
    title VARCHAR(512),
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
    transcript_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    analysis_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    recording_url TEXT,
    meeting_url TEXT,
    bot_joined_at TIMESTAMPTZ,
    admin_review_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    analysis_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captured_calls_org
    ON captured_calls (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_captured_calls_profile
    ON captured_calls (profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS captured_call_transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    captured_call_id UUID NOT NULL REFERENCES captured_calls(id) ON DELETE CASCADE,
    speaker_label VARCHAR(128),
    speaker_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    confidence FLOAT,
    is_final BOOLEAN NOT NULL DEFAULT true,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captured_call_transcripts_call
    ON captured_call_transcripts (captured_call_id, started_at);

CREATE TABLE IF NOT EXISTS unified_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    sales_rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    client_name VARCHAR(255),
    channel VARCHAR(50) NOT NULL,
    provider VARCHAR(50),
    state VARCHAR(32) NOT NULL DEFAULT 'PROCESSING',
    raw_transcript JSONB NOT NULL DEFAULT '[]'::jsonb,
    corrected_transcript JSONB NOT NULL DEFAULT '[]'::jsonb,
    transcript_corrections JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_analysis JSONB,
    tactical_corrections JSONB NOT NULL DEFAULT '[]'::jsonb,
    rep_feedback TEXT,
    meeting_url TEXT,
    external_meeting_id VARCHAR(512),
    recall_bot_id VARCHAR(128),
    gateway_session_key VARCHAR(128),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    released_at TIMESTAMPTZ,
    released_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    rep_viewed_at TIMESTAMPTZ,
    flagged_for_1on1 BOOLEAN NOT NULL DEFAULT false,
    manager_score INTEGER,
    manager_coaching_notes TEXT,
    processing_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unified_sessions_org
    ON unified_sessions (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_sessions_rep
    ON unified_sessions (sales_rep_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_unified_sessions_state
    ON unified_sessions (organization_id, state);
