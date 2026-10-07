-- Company Information hardening, phase 1 (onboarding_rag tables). Additive only.
-- Run after onboarding_rag.sql.
--
-- Rollback:
--   ALTER TABLE onboarding_rag_documents DROP COLUMN IF EXISTS document_date;
--   ALTER TABLE onboarding_rag_jobs DROP COLUMN IF EXISTS unreadable_files;

-- The document's own date (file metadata). NULL = undeterminable, surfaced as "unknown age".
ALTER TABLE onboarding_rag_documents
    ADD COLUMN IF NOT EXISTS document_date TIMESTAMPTZ;

-- Uploaded files that produced no text, by name, so the UI never counts them as read.
-- [{ filename, section_id, status: unreadable_environment | read_failed, reason }]
ALTER TABLE onboarding_rag_jobs
    ADD COLUMN IF NOT EXISTS unreadable_files JSONB NOT NULL DEFAULT '[]'::jsonb;
