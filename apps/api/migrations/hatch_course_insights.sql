-- Course analytics: enrollment due date + per-lesson time events.

ALTER TABLE hatch_enrollments
    ADD COLUMN IF NOT EXISTS target_finish_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS hatch_time_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    enrollment_id UUID NOT NULL REFERENCES hatch_enrollments(id) ON DELETE CASCADE,
    module_id UUID REFERENCES hatch_modules(id) ON DELETE SET NULL,
    block_id UUID REFERENCES hatch_module_content_blocks(id) ON DELETE SET NULL,
    activity_type VARCHAR(20) NOT NULL,
    seconds INTEGER NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_hatch_time_events_user_id ON hatch_time_events (user_id);
CREATE INDEX IF NOT EXISTS ix_hatch_time_events_enrollment_id ON hatch_time_events (enrollment_id);
CREATE INDEX IF NOT EXISTS ix_hatch_time_events_module_id ON hatch_time_events (module_id);
