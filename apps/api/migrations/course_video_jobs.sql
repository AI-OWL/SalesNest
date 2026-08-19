-- Hatch module animated video pipeline jobs
-- Apply: psql $DATABASE_URL -f migrations/course_video_jobs.sql

CREATE TABLE IF NOT EXISTS hatch_module_video_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES hatch_modules(id) ON DELETE CASCADE,
  initiated_by_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'queued',
  step_label VARCHAR(128) NULL,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  error_detail TEXT NULL,
  scene_count INTEGER NULL,
  script_path TEXT NULL,
  props_path TEXT NULL,
  local_mp4_path TEXT NULL,
  storage_key TEXT NULL,
  video_url TEXT NULL,
  duration_seconds DOUBLE PRECISION NULL,
  content_block_id UUID NULL REFERENCES hatch_module_content_blocks(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS ix_hatch_module_video_jobs_org
  ON hatch_module_video_jobs (organization_id);
CREATE INDEX IF NOT EXISTS ix_hatch_module_video_jobs_module
  ON hatch_module_video_jobs (module_id);
CREATE INDEX IF NOT EXISTS ix_hatch_module_video_jobs_status
  ON hatch_module_video_jobs (status);
CREATE INDEX IF NOT EXISTS ix_hatch_module_video_jobs_course
  ON hatch_module_video_jobs (course_id);

-- Per-lesson videos: theory/read block this job dramatizes
ALTER TABLE hatch_module_video_jobs
  ADD COLUMN IF NOT EXISTS source_block_id UUID
  REFERENCES hatch_module_content_blocks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_hatch_module_video_jobs_source_block
  ON hatch_module_video_jobs (source_block_id);

-- Explicit Regenerate uses the LLM script path; first-time generate stays templated.
ALTER TABLE hatch_module_video_jobs
  ADD COLUMN IF NOT EXISTS use_llm_script BOOLEAN NOT NULL DEFAULT FALSE;
