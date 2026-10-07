-- Company Information hardening, phase 1: org-scoped per-field freshness + confidence.
-- Additive only. Run after onboarding_rag_field_dates.sql.
--
-- Rollback:
--   DROP TABLE IF EXISTS company_information_field_meta;

-- Org-scoped per-field metadata for Company Information after onboarding. Values stay
-- in company_dna; this table only describes where each extracted value came from.
-- field_key uses the onboarding_rag field registry keys ("products.pricing_model").
CREATE TABLE IF NOT EXISTS company_information_field_meta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    field_key TEXT NOT NULL,
    freshness_topic TEXT NOT NULL,
    source_document_date TIMESTAMPTZ,
    extracted_at TIMESTAMPTZ NOT NULL,
    confidence_score DOUBLE PRECISION NOT NULL,
    value_source TEXT NOT NULL DEFAULT 'extraction',
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    rag_session_id TEXT,
    -- Set by the flag-outdated flow (phase 3); overrides computed freshness.
    flagged_outdated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    flagged_outdated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT company_information_field_meta_org_field_unique
        UNIQUE (organization_id, field_key),
    CONSTRAINT company_information_field_meta_topic_check CHECK (
        freshness_topic IN (
            'pricing', 'objections', 'competitors', 'sales_process',
            'team_and_training', 'company', 'general'
        )
    ),
    CONSTRAINT company_information_field_meta_value_source_check CHECK (
        value_source IN ('extraction', 'admin_entry', 'conflict_resolution')
    ),
    CONSTRAINT company_information_field_meta_confidence_check CHECK (
        confidence_score >= 0 AND confidence_score <= 1
    ),
    -- flagged_outdated_by may be nulled by profile deletion; the flag itself must survive.
    CONSTRAINT company_information_field_meta_flag_pair_check CHECK (
        flagged_outdated_by IS NULL OR flagged_outdated_at IS NOT NULL
    )
);

-- Lookups are always org-scoped; the unique constraint's index covers (organization_id, field_key).
CREATE INDEX IF NOT EXISTS idx_company_information_field_meta_flagged
    ON company_information_field_meta (organization_id, flagged_outdated_at)
    WHERE flagged_outdated_at IS NOT NULL;
