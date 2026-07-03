-- Gap completeness report for onboarding RAG autofill (layered on extraction).
-- Run after onboarding_rag.sql.

ALTER TABLE onboarding_rag_autofill_maps
    ADD COLUMN IF NOT EXISTS gap_report JSONB;

COMMENT ON COLUMN onboarding_rag_autofill_maps.gap_report IS
    'Per-upload-section completeness after RAG extraction: complete vs incomplete + missing field labels';
