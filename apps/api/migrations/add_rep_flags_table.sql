-- Coaching flags for admin/manager follow-up on reps (team skill analytics).
CREATE TABLE IF NOT EXISTS rep_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    reason TEXT NOT NULL DEFAULT 'coaching',
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rep_flags_org_rep ON rep_flags (organization_id, rep_id);
CREATE INDEX IF NOT EXISTS idx_rep_flags_admin_unresolved
    ON rep_flags (admin_id, rep_id)
    WHERE resolved = FALSE;
