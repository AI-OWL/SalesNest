-- Run once on Postgres (e.g. Supabase SQL editor) so report cards can store AI transcript line fixes.
ALTER TABLE session_report_cards
  ADD COLUMN IF NOT EXISTS transcript_corrections_json JSONB;

-- Skill radar, vocal/delivery insights, focus areas, growth narrative (OpenAI-generated).
ALTER TABLE session_report_cards
  ADD COLUMN IF NOT EXISTS growth_insights_json JSONB;
