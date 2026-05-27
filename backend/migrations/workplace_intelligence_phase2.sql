-- Phase 2: Workplace multi-agent intelligence runs (mirror for backend deploys)
-- Canonical copy also lives in apps/ai-orchestrator/supabase/migrations/

DO $$ BEGIN
    CREATE TYPE workplace_intelligence_run_status AS ENUM (
        'pending',
        'processing',
        'completed',
        'failed',
        'awaiting_review'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS workplace_intelligence_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    ingestion_job_id UUID NULL REFERENCES workplace_ingestion_jobs(id) ON DELETE SET NULL,
    status workplace_intelligence_run_status NOT NULL DEFAULT 'pending',
    summary_signals JSONB NOT NULL DEFAULT '{}'::jsonb,
    coaching_patterns JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_log TEXT NULL,
    time_window_start TIMESTAMPTZ NULL,
    time_window_end TIMESTAMPTZ NULL,
    langgraph_thread_id VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplace_intelligence_runs_org
    ON workplace_intelligence_runs (organization_id);

CREATE INDEX IF NOT EXISTS idx_workplace_intelligence_runs_status
    ON workplace_intelligence_runs (status);

CREATE INDEX IF NOT EXISTS idx_workplace_intelligence_runs_ingestion_job
    ON workplace_intelligence_runs (ingestion_job_id);
