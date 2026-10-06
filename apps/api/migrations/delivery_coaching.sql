-- Track A: delivery skill flags. Fixed thresholds, safe to rank.
CREATE TABLE IF NOT EXISTS skill_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    session_id UUID NOT NULL,
    event_type TEXT NOT NULL,
    timestamp_in_call DOUBLE PRECISION,
    severity_or_value DOUBLE PRECISION NOT NULL,
    deal_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_skill_events_org_rep ON skill_events (organization_id, rep_id, created_at DESC);

-- Track B: how the rep naturally talks. No foreign keys, on purpose.
-- Do not join this table into scores, leaderboards, or Hatch pass/fail.
CREATE TABLE IF NOT EXISTS rep_style_profiles (
    rep_id UUID PRIMARY KEY,
    baseline_wpm DOUBLE PRECISION,
    baseline_pitch_range DOUBLE PRECISION,
    baseline_energy_level TEXT,
    baseline_pause_tendency DOUBLE PRECISION,
    sample_count INTEGER NOT NULL DEFAULT 0,
    confidence_level TEXT NOT NULL DEFAULT 'low',
    disputed_at_sample_count INTEGER,
    recent_samples JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coaching_messages_shown (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rep_id UUID NOT NULL,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    session_id UUID NOT NULL,
    message_template_id TEXT NOT NULL,
    style_tag_used TEXT NOT NULL,
    message_text TEXT NOT NULL,
    event_type TEXT,
    shown_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    rep_marked_helpful BOOLEAN,
    followup_improved BOOLEAN
);

CREATE INDEX IF NOT EXISTS idx_coaching_messages_rep ON coaching_messages_shown (rep_id, shown_at DESC);
