-- Explicit Regenerate (force=true) stores use_llm_script so Step 1 can take the LLM path.
-- This repo uses SQL migrations (not Alembic). Apply:
--   psql "$DATABASE_URL" -f apps/api/migrations/hatch_module_video_jobs_use_llm_script.sql

ALTER TABLE hatch_module_video_jobs
  ADD COLUMN IF NOT EXISTS use_llm_script BOOLEAN NOT NULL DEFAULT FALSE;
