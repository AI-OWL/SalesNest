-- Phase 4: Evidence ledger for verified workplace claims (post-approval audit trail)
--
-- Prerequisites:
--   - workplace_intelligence_phase2.sql (+ patch)
--   - workplace_intelligence_phase3_signals.sql

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r'
          AND n.nspname = 'public'
          AND c.relname = 'workplace_intelligence_runs'
    ) THEN
        RAISE EXCEPTION
            'workplace_intelligence_runs missing. Apply phase2 migrations before phase4 evidence ledger.';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS workplace_evidence_ledgers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    intelligence_run_id UUID NOT NULL REFERENCES workplace_intelligence_runs(id) ON DELETE CASCADE,
    claim_type VARCHAR(32) NOT NULL, -- pattern|mistake|problem|proposal|refusal
    claim_text TEXT NOT NULL,
    citations JSONB NOT NULL DEFAULT '[]'::jsonb,
    confidence NUMERIC(5,4) NULL,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'verified',
    retrieval_path JSONB NOT NULL DEFAULT '[]'::jsonb,
    supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    contradictions JSONB NOT NULL DEFAULT '[]'::jsonb,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_evidence_ledgers_org_created
    ON workplace_evidence_ledgers (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workplace_evidence_ledgers_run
    ON workplace_evidence_ledgers (intelligence_run_id);
