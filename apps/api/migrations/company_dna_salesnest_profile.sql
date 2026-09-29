-- SalesNest extended Company Information (one row per organization / workspace).
-- Run against Postgres (Supabase). Safe to re-run.

ALTER TABLE company_dna
  ADD COLUMN IF NOT EXISTS product_description TEXT,
  ADD COLUMN IF NOT EXISTS value_propositions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS icp_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS objections_profile JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS competitors_profile JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS pricing_context TEXT,
  ADD COLUMN IF NOT EXISTS deal_size_avg INTEGER,
  ADD COLUMN IF NOT EXISTS sales_cycle_days INTEGER,
  ADD COLUMN IF NOT EXISTS winning_patterns TEXT,
  ADD COLUMN IF NOT EXISTS call_summary TEXT,
  ADD COLUMN IF NOT EXISTS health_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS source_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dna_built_at TIMESTAMP WITH TIME ZONE;

COMMENT ON COLUMN company_dna.icp_profile IS 'Structured ICP: description, company_size, buyer_role, pain_points, goals';
COMMENT ON COLUMN company_dna.objections_profile IS 'Array of {text, frequency, ai_response}';
COMMENT ON COLUMN company_dna.competitors_profile IS 'Array of {name, positioning, our_differentiator, intel_score}';
COMMENT ON COLUMN company_dna.health_scores IS '{overall, product, objections, competitors, icp, pricing}';
