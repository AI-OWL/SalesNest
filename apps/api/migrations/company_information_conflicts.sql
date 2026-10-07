-- Company Information hardening, phase 2: cross-document conflicts.
-- Additive only. Run after company_information_field_health.sql.
--
-- Rollback:
--   DROP TABLE IF EXISTS company_information_conflicts;

-- One row per (onboarding RAG session, field) where source files disagree.
-- Created before the organization exists; organization_id is attached at complete-team.
-- candidates: [{ "value": str, "sources": [{filename, page, source_type, document_date}], "confidence": float|null }]
CREATE TABLE IF NOT EXISTS company_information_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT NOT NULL,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    field_key TEXT NOT NULL,
    candidates JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'unresolved',
    resolution_source TEXT,
    resolved_value TEXT,
    resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    deferred_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    deferred_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT company_information_conflicts_session_field_unique
        UNIQUE (session_id, field_key),
    CONSTRAINT company_information_conflicts_status_check CHECK (
        status IN ('unresolved', 'resolved', 'deferred')
    ),
    CONSTRAINT company_information_conflicts_resolution_source_check CHECK (
        resolution_source IS NULL OR resolution_source IN ('candidate', 'custom')
    ),
    CONSTRAINT company_information_conflicts_candidates_check CHECK (
        jsonb_typeof(candidates) = 'array'
    ),
    -- resolved_by may be nulled by profile deletion; the resolution itself must survive.
    CONSTRAINT company_information_conflicts_resolved_check CHECK (
        status <> 'resolved'
        OR (resolved_value IS NOT NULL AND resolved_at IS NOT NULL AND resolution_source IS NOT NULL)
    ),
    CONSTRAINT company_information_conflicts_deferred_check CHECK (
        status <> 'deferred' OR deferred_at IS NOT NULL
    )
);

-- Review screen and admin view list open conflicts per org.
CREATE INDEX IF NOT EXISTS idx_company_information_conflicts_org_open
    ON company_information_conflicts (organization_id, status)
    WHERE status <> 'resolved';
