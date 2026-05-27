-- Phase 3: Normalized signals + curriculum proposals (written only after HITL approval).
--
-- PREREQUISITE — if you see "relation workplace_intelligence_runs does not exist", apply first:
--   1. workplace_ingestion_phase1.sql (+ phase1_patch)
--   2. workplace_intelligence_phase2.sql
--   3. workplace_intelligence_phase2_patch.sql
-- Then re-run THIS file.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r'
          AND n.nspname = 'public'
          AND c.relname = 'workplace_intelligence_runs'
    ) THEN
        RAISE EXCEPTION
            'workplace_intelligence_runs missing. Run workplace_intelligence_phase2.sql and workplace_intelligence_phase2_patch.sql before workplace_intelligence_phase3_signals.sql';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS workplace_signals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    intelligence_run_id UUID NOT NULL REFERENCES workplace_intelligence_runs(id) ON DELETE CASCADE,
    signal_type VARCHAR(32) NOT NULL,
    title VARCHAR(512) NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    evidence_event_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_signals_org
    ON workplace_signals (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workplace_signals_run
    ON workplace_signals (intelligence_run_id);

CREATE TABLE IF NOT EXISTS workplace_curriculum_proposals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    intelligence_run_id UUID NOT NULL REFERENCES workplace_intelligence_runs(id) ON DELETE CASCADE,
    module_title VARCHAR(512) NOT NULL,
    target_skill_gap TEXT NOT NULL DEFAULT '',
    outline_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    evidence_event_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'approved',
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_curriculum_proposals_org
    ON workplace_curriculum_proposals (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workplace_curriculum_proposals_run
    ON workplace_curriculum_proposals (intelligence_run_id);
