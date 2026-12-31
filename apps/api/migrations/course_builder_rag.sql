-- Course builder RAG: sources, chunks, module review, and multi-assign.
-- Requires pgvector. Tables use organization_id to match existing SalesNest tenancy.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS connector_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'disconnected',
    encrypted_tokens_ref TEXT,
    last_synced_at TIMESTAMPTZ,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT connector_accounts_provider_chk CHECK (
        provider IN ('google_drive', 'notion', 'confluence', 'sharepoint', 'salesforce', 'gong')
    ),
    CONSTRAINT connector_accounts_status_chk CHECK (
        status IN ('connected', 'expired', 'disconnected')
    ),
    CONSTRAINT connector_accounts_org_provider_uq UNIQUE (organization_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_connector_accounts_org
    ON connector_accounts (organization_id);

CREATE TABLE IF NOT EXISTS course_builder_courses (
    id UUID PRIMARY KEY REFERENCES hatch_courses(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    scope_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    grounding_mode VARCHAR(20) NOT NULL DEFAULT 'hybrid',
    media_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    brand_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    citation_coverage NUMERIC(5,2) NOT NULL DEFAULT 0,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT course_builder_courses_grounding_chk CHECK (
        grounding_mode IN ('closed_book', 'hybrid', 'open_web')
    ),
    CONSTRAINT course_builder_courses_status_chk CHECK (
        status IN ('draft', 'generating', 'in_review', 'published')
    )
);

CREATE INDEX IF NOT EXISTS idx_course_builder_courses_org
    ON course_builder_courses (organization_id, status);

CREATE TABLE IF NOT EXISTS course_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_draft_id UUID NOT NULL REFERENCES course_builder_courses(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    source_type VARCHAR(20) NOT NULL,
    provider VARCHAR(32),
    external_id TEXT,
    title TEXT NOT NULL,
    storage_path TEXT,
    mime_type VARCHAR(120),
    ingestion_status VARCHAR(20) NOT NULL DEFAULT 'queued',
    chunk_count INTEGER NOT NULL DEFAULT 0,
    checksum VARCHAR(64),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT course_sources_type_chk CHECK (source_type IN ('upload', 'url', 'connector')),
    CONSTRAINT course_sources_status_chk CHECK (
        ingestion_status IN ('queued', 'chunking', 'embedding', 'ready', 'failed')
    )
);

CREATE INDEX IF NOT EXISTS idx_course_sources_draft
    ON course_sources (course_draft_id, ingestion_status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_course_sources_draft_checksum
    ON course_sources (course_draft_id, checksum)
    WHERE checksum IS NOT NULL;

CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id UUID NOT NULL REFERENCES course_sources(id) ON DELETE CASCADE,
    course_draft_id UUID NOT NULL REFERENCES course_builder_courses(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    search_tsv tsvector,
    embedding vector(1536),
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT document_chunks_source_idx_uq UNIQUE (source_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_draft
    ON document_chunks (course_draft_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_tsv
    ON document_chunks USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding
    ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE OR REPLACE FUNCTION course_builder_chunks_tsv_trigger() RETURNS trigger AS $$
BEGIN
    NEW.search_tsv := to_tsvector('english', coalesce(NEW.content, ''));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_document_chunks_tsv ON document_chunks;
CREATE TRIGGER trg_document_chunks_tsv
    BEFORE INSERT OR UPDATE OF content ON document_chunks
    FOR EACH ROW EXECUTE PROCEDURE course_builder_chunks_tsv_trigger();

CREATE TABLE IF NOT EXISTS course_builder_modules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES course_builder_courses(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    sections_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    key_talking_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    objection_drills JSONB NOT NULL DEFAULT '[]'::jsonb,
    quiz_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    citations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    grounding_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT course_builder_modules_approval_chk CHECK (
        approval_status IN ('pending', 'approved', 'needs_edit')
    ),
    CONSTRAINT course_builder_modules_order_uq UNIQUE (course_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_course_builder_modules_course
    ON course_builder_modules (course_id, order_index);

CREATE TABLE IF NOT EXISTS course_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES course_builder_courses(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    target_type VARCHAR(12) NOT NULL,
    target_id UUID NOT NULL,
    assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    due_at TIMESTAMPTZ,
    notify_channels JSONB NOT NULL DEFAULT '["in_app"]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT course_assignments_target_chk CHECK (target_type IN ('team', 'user')),
    CONSTRAINT course_assignments_unique UNIQUE (course_id, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS idx_course_assignments_course
    ON course_assignments (course_id, organization_id);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = '_enable_org_rls') THEN
        PERFORM public._enable_org_rls('connector_accounts', 'organization_id');
        PERFORM public._enable_org_rls('course_builder_courses', 'organization_id');
        PERFORM public._enable_org_rls('course_sources', 'organization_id');
        PERFORM public._enable_org_rls('document_chunks', 'organization_id');
        PERFORM public._enable_org_rls('course_builder_modules', 'organization_id');
        PERFORM public._enable_org_rls('course_assignments', 'organization_id');
    END IF;
END $$;
