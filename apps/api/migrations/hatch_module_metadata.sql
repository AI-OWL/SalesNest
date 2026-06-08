-- Module authoring metadata (experience tags, end-of-module voice practice config)
ALTER TABLE hatch_modules
  ADD COLUMN IF NOT EXISTS module_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN hatch_modules.module_metadata IS 'Authoring: experience_level_tag, level, end_of_module_practice, etc.';

-- Rep progress for apply-knowledge voice gate
ALTER TABLE hatch_module_progress
  ADD COLUMN IF NOT EXISTS module_practice JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN hatch_module_progress.module_practice IS '{passed, attempts, last_score, last_attempt_at} for end-of-module practice';
