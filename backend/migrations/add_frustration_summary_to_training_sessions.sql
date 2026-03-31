-- Frustration engine summary for post-session report cards (additive column).
ALTER TABLE training_sessions
  ADD COLUMN IF NOT EXISTS frustration_summary_json JSONB;
