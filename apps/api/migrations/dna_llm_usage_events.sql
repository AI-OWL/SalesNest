-- DNA-related LLM token usage event log (admin brief + CRM enrichment/refresh).
-- Safe to re-run: CREATE IF NOT EXISTS / INDEX IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS dna_llm_usage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    source VARCHAR(32) NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    model VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dna_llm_usage_events_org_created
    ON dna_llm_usage_events (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dna_llm_usage_events_source_created
    ON dna_llm_usage_events (source, created_at DESC);

COMMENT ON TABLE dna_llm_usage_events IS
    'Append-only log of OpenAI token usage for DNA admin-brief and CRM enrichment paths.';

COMMENT ON COLUMN dna_llm_usage_events.source IS
    'admin_brief | crm_enrichment | crm_refresh';
