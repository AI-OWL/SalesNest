-- Admin-authored Training Hub scenarios assigned to specific reps.
CREATE TABLE IF NOT EXISTS playground_scenario_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    scenario_id UUID NOT NULL REFERENCES playground_scenarios(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    assigned_by_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (scenario_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_psa_org_user
    ON playground_scenario_assignments (organization_id, user_id);

CREATE INDEX IF NOT EXISTS idx_psa_scenario
    ON playground_scenario_assignments (scenario_id);
