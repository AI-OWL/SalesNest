-- Course engine Phase 1: provenance, scoring snapshots, field versions.
-- Idempotent. Does NOT rewrite stored pass thresholds or existing pass/fail rows.
--
-- Rollback:
--   ALTER TABLE hatch_module_content_blocks
--     DROP COLUMN IF EXISTS provenance,
--     DROP COLUMN IF EXISTS critical,
--     DROP COLUMN IF EXISTS status,
--     DROP COLUMN IF EXISTS estimated_seconds,
--     DROP COLUMN IF EXISTS objective_key,
--     DROP COLUMN IF EXISTS source_ids,
--     DROP COLUMN IF EXISTS source_versions,
--     DROP COLUMN IF EXISTS variants,
--     DROP COLUMN IF EXISTS harness_results,
--     DROP COLUMN IF EXISTS lesson_key,
--     DROP COLUMN IF EXISTS lesson_title,
--     DROP COLUMN IF EXISTS sort_order,
--     DROP COLUMN IF EXISTS required;
--   ALTER TABLE hatch_courses
--     DROP COLUMN IF EXISTS goal,
--     DROP COLUMN IF EXISTS outcomes,
--     DROP COLUMN IF EXISTS trigger,
--     DROP COLUMN IF EXISTS difficulty,
--     DROP COLUMN IF EXISTS health_score,
--     DROP COLUMN IF EXISTS content_version;
--   ALTER TABLE hatch_modules
--     DROP COLUMN IF EXISTS objectives,
--     DROP COLUMN IF EXISTS certification_gate,
--     DROP COLUMN IF EXISTS estimated_minutes,
--     DROP COLUMN IF EXISTS version;
--   ALTER TABLE hatch_modules DROP CONSTRAINT IF EXISTS hatch_modules_status_check;
--   ALTER TABLE hatch_modules ADD CONSTRAINT hatch_modules_status_check
--     CHECK (status IN ('draft', 'ready'));
--   ALTER TABLE company_information_field_meta DROP COLUMN IF EXISTS version;
--   DROP TABLE IF EXISTS hatch_quiz_attempt_items;
--   ALTER TABLE hatch_quiz_attempts
--     DROP COLUMN IF EXISTS attempt_no,
--     DROP COLUMN IF EXISTS status,
--     DROP COLUMN IF EXISTS threshold_snapshot,
--     DROP COLUMN IF EXISTS content_version,
--     DROP COLUMN IF EXISTS idempotency_key,
--     DROP COLUMN IF EXISTS per_objective,
--     DROP COLUMN IF EXISTS diagnosis,
--     DROP COLUMN IF EXISTS carried_over,
--     DROP COLUMN IF EXISTS relearn_completed_at;
--   ALTER TABLE hatch_call_attempts
--     DROP COLUMN IF EXISTS attempt_no,
--     DROP COLUMN IF EXISTS status,
--     DROP COLUMN IF EXISTS threshold_snapshot,
--     DROP COLUMN IF EXISTS content_version,
--     DROP COLUMN IF EXISTS idempotency_key,
--     DROP COLUMN IF EXISTS per_objective,
--     DROP COLUMN IF EXISTS diagnosis,
--     DROP COLUMN IF EXISTS carried_over,
--     DROP COLUMN IF EXISTS relearn_completed_at;
--   DROP TABLE IF EXISTS course_engine_settings;

-- hatch_courses.version already exists as a string label. content_version is the integer snapshot.
ALTER TABLE hatch_courses
    ADD COLUMN IF NOT EXISTS goal TEXT,
    ADD COLUMN IF NOT EXISTS outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS trigger TEXT,
    ADD COLUMN IF NOT EXISTS difficulty TEXT,
    ADD COLUMN IF NOT EXISTS health_score DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS content_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE hatch_courses DROP CONSTRAINT IF EXISTS hatch_courses_content_version_check;
ALTER TABLE hatch_courses
    ADD CONSTRAINT hatch_courses_content_version_check CHECK (content_version >= 1);

ALTER TABLE hatch_modules
    ADD COLUMN IF NOT EXISTS objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS certification_gate JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE hatch_modules DROP CONSTRAINT IF EXISTS hatch_modules_version_check;
ALTER TABLE hatch_modules
    ADD CONSTRAINT hatch_modules_version_check CHECK (version >= 1);

-- Widen editorial status. Existing rows stay draft/ready. No data rewrite.
ALTER TABLE hatch_modules DROP CONSTRAINT IF EXISTS hatch_modules_status_check;
ALTER TABLE hatch_modules
    ADD CONSTRAINT hatch_modules_status_check
    CHECK (status IN ('draft', 'ready', 'in_review', 'needs_review'));

ALTER TABLE hatch_module_content_blocks
    ADD COLUMN IF NOT EXISTS provenance TEXT,
    ADD COLUMN IF NOT EXISTS critical BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS status TEXT,
    ADD COLUMN IF NOT EXISTS estimated_seconds INTEGER,
    ADD COLUMN IF NOT EXISTS objective_key TEXT,
    ADD COLUMN IF NOT EXISTS source_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS source_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS harness_results JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS lesson_key TEXT,
    ADD COLUMN IF NOT EXISTS lesson_title TEXT,
    ADD COLUMN IF NOT EXISTS sort_order INTEGER,
    ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE hatch_module_content_blocks DROP CONSTRAINT IF EXISTS hatch_blocks_status_check;
ALTER TABLE hatch_module_content_blocks
    ADD CONSTRAINT hatch_blocks_status_check
    CHECK (
        status IS NULL
        OR status IN ('draft', 'in_review', 'published', 'ready', 'needs_review', 'archived')
    );

ALTER TABLE hatch_module_content_blocks DROP CONSTRAINT IF EXISTS hatch_blocks_provenance_check;
ALTER TABLE hatch_module_content_blocks
    ADD CONSTRAINT hatch_blocks_provenance_check
    CHECK (
        provenance IS NULL
        OR provenance IN ('verified', 'admin_asserted', 'ai_suggested', 'external_web')
    );

UPDATE hatch_module_content_blocks
SET sort_order = order_index
WHERE sort_order IS NULL;

ALTER TABLE company_information_field_meta
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE company_information_field_meta DROP CONSTRAINT IF EXISTS company_information_field_meta_version_check;
ALTER TABLE company_information_field_meta
    ADD CONSTRAINT company_information_field_meta_version_check CHECK (version >= 1);

ALTER TABLE hatch_quiz_attempts
    ADD COLUMN IF NOT EXISTS attempt_no INTEGER,
    ADD COLUMN IF NOT EXISTS status TEXT,
    ADD COLUMN IF NOT EXISTS threshold_snapshot DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS content_version INTEGER,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
    ADD COLUMN IF NOT EXISTS per_objective JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS diagnosis TEXT,
    ADD COLUMN IF NOT EXISTS carried_over JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS relearn_completed_at TIMESTAMPTZ;

ALTER TABLE hatch_quiz_attempts DROP CONSTRAINT IF EXISTS hatch_quiz_attempts_threshold_check;
ALTER TABLE hatch_quiz_attempts
    ADD CONSTRAINT hatch_quiz_attempts_threshold_check
    CHECK (threshold_snapshot IS NULL OR threshold_snapshot >= 0.8);

CREATE UNIQUE INDEX IF NOT EXISTS uq_hatch_quiz_attempts_idempotency
    ON hatch_quiz_attempts (module_progress_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

ALTER TABLE hatch_call_attempts
    ADD COLUMN IF NOT EXISTS attempt_no INTEGER,
    ADD COLUMN IF NOT EXISTS status TEXT,
    ADD COLUMN IF NOT EXISTS threshold_snapshot DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS content_version INTEGER,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
    ADD COLUMN IF NOT EXISTS per_objective JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS diagnosis TEXT,
    ADD COLUMN IF NOT EXISTS carried_over JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS relearn_completed_at TIMESTAMPTZ;

ALTER TABLE hatch_call_attempts DROP CONSTRAINT IF EXISTS hatch_call_attempts_threshold_check;
ALTER TABLE hatch_call_attempts
    ADD CONSTRAINT hatch_call_attempts_threshold_check
    CHECK (threshold_snapshot IS NULL OR threshold_snapshot >= 0.8);

CREATE UNIQUE INDEX IF NOT EXISTS uq_hatch_call_attempts_idempotency
    ON hatch_call_attempts (module_progress_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS hatch_quiz_attempt_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES hatch_quiz_attempts(id) ON DELETE CASCADE,
    objective_key TEXT,
    variant_id TEXT,
    answer JSONB,
    correct BOOLEAN NOT NULL,
    critical BOOLEAN NOT NULL DEFAULT FALSE,
    confidence TEXT,
    time_ms INTEGER,
    source_version INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hatch_quiz_attempt_items_attempt
    ON hatch_quiz_attempt_items (attempt_id);

CREATE TABLE IF NOT EXISTS course_engine_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    pass_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    per_objective_floor DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    attempt_cap_per_24h INTEGER NOT NULL DEFAULT 5,
    escalate_fail_count INTEGER NOT NULL DEFAULT 3,
    carry_over_days INTEGER NOT NULL DEFAULT 7,
    stuck_gate_days INTEGER NOT NULL DEFAULT 3,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT course_engine_settings_pass_floor CHECK (
        pass_threshold >= 0.8 AND pass_threshold <= 1
    ),
    CONSTRAINT course_engine_settings_objective_floor CHECK (
        per_objective_floor >= 0.7 AND per_objective_floor <= 1
    ),
    CONSTRAINT course_engine_settings_attempt_cap CHECK (
        attempt_cap_per_24h BETWEEN 1 AND 20
    ),
    CONSTRAINT course_engine_settings_escalate CHECK (
        escalate_fail_count BETWEEN 2 AND 5
    )
);
