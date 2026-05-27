-- Phase 2.5: Company DNA document chunk storage (evidence-backed Workplace RAG)
--
-- Purpose:
--   - Persist uploaded Company DNA documents as redacted chunks.
--   - Make chunks available as evidence items inside the Workplace context-pack.
--
-- Notes:
--   - Redaction is performed by the upload endpoint; this migration stores redacted-only text.
--   - Evidence chunk ids are stable UUIDs (chunk.id) and can be referenced from
--     workplace_intelligence quality gate and evidence ledger.

CREATE TABLE IF NOT EXISTS company_dna_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    uploaded_by_id UUID REFERENCES profiles(id) ON DELETE SET NULL,

    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    extracted_text_redacted TEXT NOT NULL,
    char_count INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_company_dna_documents_org_created
    ON company_dna_documents (organization_id, created_at DESC);


CREATE TABLE IF NOT EXISTS company_dna_document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES company_dna_documents(id) ON DELETE CASCADE,

    chunk_index INTEGER NOT NULL DEFAULT 0,
    provider TEXT NOT NULL DEFAULT 'company_dna_document',
    section_name TEXT NOT NULL DEFAULT 'document',
    page_number INTEGER NULL,

    trust_score NUMERIC(5,4) NULL,

    -- evidence-friendly identity fields (aligns with workplace context-pack contract)
    author_external_id TEXT NULL,
    author_email TEXT NULL,
    author_display_name TEXT NULL,
    thread_id TEXT NULL,
    channel_name TEXT NULL,

    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    body_redacted TEXT NOT NULL,

    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_company_dna_doc_chunks_org_occurred
    ON company_dna_document_chunks (organization_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_company_dna_doc_chunks_doc
    ON company_dna_document_chunks (document_id);

