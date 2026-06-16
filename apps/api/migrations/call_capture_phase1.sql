-- Call Capture Phase 1: rep-scoped connections + captured calls (Fireflies-style)

CREATE TABLE IF NOT EXISTS call_capture_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'disconnected',
    connection_kind VARCHAR(32) NOT NULL DEFAULT 'oauth',
    bot_status VARCHAR(32) NOT NULL DEFAULT 'inactive',
    credentials_encrypted TEXT,
    config JSONB NOT NULL DEFAULT '{}',
    last_call_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT call_capture_connections_unique UNIQUE (organization_id, profile_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_call_capture_connections_profile
    ON call_capture_connections (profile_id, status);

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

CREATE INDEX IF NOT EXISTS idx_call_capture_oauth_states_expires
    ON call_capture_oauth_states (expires_at)
    WHERE consumed_at IS NULL;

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
    analysis_summary JSONB NOT NULL DEFAULT '{}',
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captured_calls_profile_started
    ON captured_calls (profile_id, started_at DESC);

CREATE TABLE IF NOT EXISTS captured_call_transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    captured_call_id UUID NOT NULL REFERENCES captured_calls(id) ON DELETE CASCADE,
    speaker_label VARCHAR(128),
    speaker_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    confidence REAL,
    is_final BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captured_call_transcripts_call
    ON captured_call_transcripts (captured_call_id, started_at);
