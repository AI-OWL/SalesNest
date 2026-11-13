-- DO NOT APPLY until the legacy-threshold report is approved.
-- Rewrites stored bars below 0.8 up to 0.8.
-- Does not change hatch_quiz_attempts.passed, hatch_call_attempts.passed,
-- or hatch_module_progress pass flags. Existing certifications stay passed.
--
-- Rollback: not automatic. Restore the values from the legacy-threshold report.

UPDATE hatch_modules
SET assessment_quiz_config = jsonb_set(
        assessment_quiz_config,
        '{pass_threshold}',
        '0.8'::jsonb,
        true
    ),
    updated_at = NOW()
WHERE assessment_quiz_config ? 'pass_threshold'
  AND (assessment_quiz_config->>'pass_threshold')::numeric < 0.8;

UPDATE hatch_modules
SET milestone_call_config = jsonb_set(
        milestone_call_config,
        '{pass_threshold}',
        '0.8'::jsonb,
        true
    ),
    updated_at = NOW()
WHERE milestone_call_config ? 'pass_threshold'
  AND (milestone_call_config->>'pass_threshold')::numeric < 0.8;

UPDATE hatch_module_content_blocks
SET content = jsonb_set(content, '{passingScore}', '80'::jsonb, true),
    updated_at = NOW()
WHERE content ? 'passingScore'
  AND (content->>'passingScore')::numeric < 80;

-- Apply only after the updates above, so existing rows do not fail the check.
ALTER TABLE hatch_modules DROP CONSTRAINT IF EXISTS hatch_modules_quiz_threshold_floor;
ALTER TABLE hatch_modules
    ADD CONSTRAINT hatch_modules_quiz_threshold_floor
    CHECK (
        assessment_quiz_config IS NULL
        OR (assessment_quiz_config->>'pass_threshold') IS NULL
        OR (assessment_quiz_config->>'pass_threshold')::numeric >= 0.8
    );

ALTER TABLE hatch_modules DROP CONSTRAINT IF EXISTS hatch_modules_call_threshold_floor;
ALTER TABLE hatch_modules
    ADD CONSTRAINT hatch_modules_call_threshold_floor
    CHECK (
        milestone_call_config IS NULL
        OR (milestone_call_config->>'pass_threshold') IS NULL
        OR (milestone_call_config->>'pass_threshold')::numeric >= 0.8
    );
