-- Indexes for /api/v1/analytics. Safe to re-run.
CREATE INDEX IF NOT EXISTS idx_call_evaluations_rooftop_created
    ON call_evaluations (rooftop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_evaluations_flagged_reviewed
    ON call_evaluations (flagged, reviewed_by_manager);
CREATE INDEX IF NOT EXISTS idx_roleplay_assignments_rooftop_created
    ON roleplay_assignments (rooftop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_roleplay_assignments_rep_created
    ON roleplay_assignments (rep_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unified_sessions_org
    ON unified_sessions (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unified_sessions_rep
    ON unified_sessions (sales_rep_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user_created
    ON training_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hatch_enrollments_org_created
    ON hatch_enrollments (organization_id, created_at DESC);
