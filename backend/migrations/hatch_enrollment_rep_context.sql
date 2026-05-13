-- Optional learner-facing metadata for course landing (due date, tag, manager note).
-- Populated via hatch_enrollments.rep_context JSONB; safe default for existing rows.

ALTER TABLE hatch_enrollments
ADD COLUMN IF NOT EXISTS rep_context JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN hatch_enrollments.rep_context IS
  'Rep-facing landing context: optional keys due_date (ISO-8601), course_tag (string), manager_note ({name, initials?, role, company, note}).';
