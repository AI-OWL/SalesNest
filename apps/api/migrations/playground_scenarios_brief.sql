-- Extra review fields for admin-authored Training Hub scenarios.
ALTER TABLE playground_scenarios
    ADD COLUMN IF NOT EXISTS brief JSONB;
