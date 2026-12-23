-- Course engine: blueprint on hatch_courses + learner SRS / progress / spaced review.
-- Idempotent. Apply with scripts/apply_course_engine_migration.py

ALTER TABLE hatch_courses
    ADD COLUMN IF NOT EXISTS blueprint JSONB;

ALTER TABLE hatch_courses
    ADD COLUMN IF NOT EXISTS blueprint_status VARCHAR(32);

CREATE TABLE IF NOT EXISTS course_lesson_progress (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    lesson_id VARCHAR(128) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'not_started',
    needs_retry INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_course_lesson_progress UNIQUE (user_id, course_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS ix_course_lesson_progress_org ON course_lesson_progress (organization_id);
CREATE INDEX IF NOT EXISTS ix_course_lesson_progress_course ON course_lesson_progress (course_id);

CREATE TABLE IF NOT EXISTS course_flashcard_srs (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    flashcard_id VARCHAR(128) NOT NULL,
    reps INTEGER NOT NULL DEFAULT 0,
    interval_days INTEGER NOT NULL DEFAULT 0,
    ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    due_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_course_flashcard_srs UNIQUE (user_id, course_id, flashcard_id)
);

CREATE INDEX IF NOT EXISTS ix_course_flashcard_srs_due ON course_flashcard_srs (user_id, due_at);

CREATE TABLE IF NOT EXISTS course_spaced_reinforcement (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    lesson_id VARCHAR(128) NOT NULL,
    kind VARCHAR(24) NOT NULL,
    offset_days INTEGER NOT NULL,
    due_at TIMESTAMPTZ NOT NULL,
    flashcard_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS ix_course_spaced_reinforcement_course ON course_spaced_reinforcement (course_id, due_at);
