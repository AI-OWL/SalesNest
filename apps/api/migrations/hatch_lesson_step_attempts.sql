-- Learner answers on lesson_sequence guided practice / open practice / check steps.
-- Additive only: per-key-point accuracy and weak-area indicators for the lesson player.

CREATE TABLE IF NOT EXISTS hatch_lesson_step_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    enrollment_id UUID NOT NULL REFERENCES hatch_enrollments(id) ON DELETE CASCADE,
    module_id UUID NOT NULL REFERENCES hatch_modules(id) ON DELETE CASCADE,
    block_id UUID NOT NULL REFERENCES hatch_module_content_blocks(id) ON DELETE CASCADE,
    lesson_key VARCHAR(120),
    step_id VARCHAR(160) NOT NULL,
    step_type VARCHAR(40) NOT NULL,
    question_id VARCHAR(160),
    key_point_id VARCHAR(160),
    correct BOOLEAN,
    score DOUBLE PRECISION,
    response JSONB,
    feedback JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_hatch_lesson_step_attempts_organization_id
    ON hatch_lesson_step_attempts (organization_id);
CREATE INDEX IF NOT EXISTS ix_hatch_lesson_step_attempts_enrollment_block
    ON hatch_lesson_step_attempts (enrollment_id, block_id);
CREATE INDEX IF NOT EXISTS ix_hatch_lesson_step_attempts_user_module
    ON hatch_lesson_step_attempts (user_id, module_id);
