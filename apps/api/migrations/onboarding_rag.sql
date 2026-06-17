-- Onboarding RAG autofill system
-- Schema-guided, field-level retrieval + structured extraction over uploaded documents.
--
-- Session-scoped (onboarding runs before an org/user exists): every row is keyed by a
-- client-generated session_id (UUID string). Rows are safe to purge on a TTL.
--
-- Requires the pgvector extension. On Supabase this is available out of the box.
-- Run against Supabase/Postgres after review.

CREATE EXTENSION IF NOT EXISTS vector;

-- ---------------------------------------------------------------------------
-- Ingestion jobs (one per upload batch / session refresh)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS onboarding_rag_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | extracting | indexing | extracting_fields | completed | failed
    tier VARCHAR(10),                               -- small | medium | large
    progress INTEGER NOT NULL DEFAULT 0,            -- 0..100 coarse progress for the UI
    error TEXT,
    stats JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_rag_jobs_session
    ON onboarding_rag_jobs (session_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Source documents (uploaded files, scraped URLs, pasted notes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS onboarding_rag_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT NOT NULL,
    job_id UUID NOT NULL REFERENCES onboarding_rag_jobs(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    source_type VARCHAR(20) NOT NULL DEFAULT 'document',  -- document | website | note
    num_pages INTEGER NOT NULL DEFAULT 0,
    char_count INTEGER NOT NULL DEFAULT 0,
    extraction_backend VARCHAR(20),                       -- docling | basic
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_rag_documents_session
    ON onboarding_rag_documents (session_id);

-- ---------------------------------------------------------------------------
-- Embedded chunks (the retrieval corpus). embedding dim = text-embedding-3-small (1536).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS onboarding_rag_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT NOT NULL,
    document_id UUID NOT NULL REFERENCES onboarding_rag_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    page_no INTEGER,
    section TEXT,
    source_type VARCHAR(20) NOT NULL DEFAULT 'document',
    filename TEXT NOT NULL,
    content_text TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    embedding vector(1536),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_rag_chunks_session
    ON onboarding_rag_chunks (session_id);

-- Cosine similarity ANN index for fast per-session retrieval.
CREATE INDEX IF NOT EXISTS idx_onboarding_rag_chunks_embedding
    ON onboarding_rag_chunks
    USING hnsw (embedding vector_cosine_ops);

-- ---------------------------------------------------------------------------
-- Autofill map (the deliverable the wizard reads). One row per session.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS onboarding_rag_autofill_maps (
    session_id TEXT PRIMARY KEY,
    job_id UUID REFERENCES onboarding_rag_jobs(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | partial | completed | failed
    fields JSONB NOT NULL DEFAULT '{}',             -- { field_key: { value, confidence, autofill, sources, group } }
    generated_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
