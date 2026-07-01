-- Gap-result email delivery state (step 8 deferred send).
-- Run after onboarding_rag_gap_report.sql.

ALTER TABLE onboarding_rag_autofill_maps
    ADD COLUMN IF NOT EXISTS gap_email_sent BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE onboarding_rag_autofill_maps
    ADD COLUMN IF NOT EXISTS gap_email_notify JSONB;

COMMENT ON COLUMN onboarding_rag_autofill_maps.gap_email_sent IS
    'True after step-8a/8b onboarding gap email was delivered for this session';

COMMENT ON COLUMN onboarding_rag_autofill_maps.gap_email_notify IS
    'Recipient + org context for deferred gap email: to_email, recipient_name, organization_id, organization_name';
