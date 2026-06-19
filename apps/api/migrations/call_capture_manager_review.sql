-- Manager coaching metadata on unified call sessions
ALTER TABLE unified_sessions
    ADD COLUMN IF NOT EXISTS rep_viewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS flagged_for_1on1 BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS manager_score INTEGER,
    ADD COLUMN IF NOT EXISTS manager_coaching_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_unified_sessions_org_started
    ON unified_sessions (organization_id, started_at DESC NULLS LAST);
