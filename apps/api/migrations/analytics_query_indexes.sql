-- Analytics query indexes (admin /analytics voice + CRM paths).
-- Idempotent. Safe to re-run.
-- Complements workspace_integrations.sql (connection_id, started_at only).

CREATE INDEX IF NOT EXISTS ix_profiles_organization_id
    ON profiles (organization_id)
    WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_workspace_sync_runs_org_started
    ON workspace_sync_runs (organization_id, started_at DESC);

CREATE INDEX IF NOT EXISTS ix_playground_scenarios_org_active
    ON playground_scenarios (organization_id, is_active)
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS ix_playground_scenarios_org_id
    ON playground_scenarios (organization_id);
