-- Company Information hardening, phase 3: post-launch "this is outdated" flags.
-- Additive only. Run after company_information_conflicts.sql.
--
-- Rollback:
--   DROP TABLE IF EXISTS company_information_field_flags;

-- Flag history. company_information_field_meta.flagged_outdated_* mirrors the first open
-- flag for fast freshness reads; this table keeps who flagged what, why, and the outcome.
-- A flag never changes the field's value: an admin confirms or corrects it.
CREATE TABLE IF NOT EXISTS company_information_field_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    field_key TEXT NOT NULL,
    flagged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    suggested_correction TEXT,
    origin TEXT NOT NULL,
    -- Practice scenario the flag was raised from (playground_scenarios.id), when origin = practice_feedback.
    scenario_id TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    resolution_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT company_information_field_flags_reason_check CHECK (
        char_length(btrim(reason)) BETWEEN 1 AND 1000
    ),
    CONSTRAINT company_information_field_flags_correction_check CHECK (
        suggested_correction IS NULL OR char_length(suggested_correction) <= 2000
    ),
    CONSTRAINT company_information_field_flags_origin_check CHECK (
        origin IN ('practice_feedback', 'company_information')
    ),
    CONSTRAINT company_information_field_flags_status_check CHECK (
        status IN ('open', 'confirmed_current', 'corrected')
    ),
    CONSTRAINT company_information_field_flags_resolved_check CHECK (
        status = 'open' OR resolved_at IS NOT NULL
    )
);

-- Idempotency: one open flag per person per field; a repeat tap returns the existing flag.
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_information_field_flags_open_per_user
    ON company_information_field_flags (organization_id, field_key, flagged_by)
    WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_company_information_field_flags_org_open
    ON company_information_field_flags (organization_id, field_key)
    WHERE status = 'open';
