-- Calendar auto-schedule dedupe lookups for unified sessions

CREATE INDEX IF NOT EXISTS idx_unified_sessions_rep_external_meeting
    ON unified_sessions (sales_rep_id, external_meeting_id)
    WHERE external_meeting_id IS NOT NULL;
