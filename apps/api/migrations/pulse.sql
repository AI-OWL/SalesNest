-- Pulse. Market cards are industry-wide. Store cards stay on one organization.
-- company_dna.industry is the only industry key. organizations.id is the dealership.

CREATE TABLE IF NOT EXISTS market_pulse_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    industry TEXT NOT NULL,
    headline TEXT NOT NULL,
    summary TEXT NOT NULL,
    category TEXT NOT NULL,
    source_url TEXT NOT NULL,
    source_name TEXT,
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ,
    relevance_score DOUBLE PRECISION NOT NULL,
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT market_pulse_items_source_url_present CHECK (length(btrim(source_url)) > 0),
    CONSTRAINT market_pulse_items_category_check CHECK (
        category IN ('rate_price', 'competitor', 'regulatory', 'sentiment_news', 'seasonal_demand')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_market_pulse_live_url
    ON market_pulse_items (industry, source_url)
    WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS ix_market_pulse_industry_published
    ON market_pulse_items (industry, published_at DESC)
    WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS store_pulse_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    headline TEXT NOT NULL,
    summary TEXT NOT NULL,
    category TEXT NOT NULL,
    source_type TEXT NOT NULL,
    source_ref_id UUID,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT store_pulse_items_category_check CHECK (
        category IN ('objection_trend', 'whats_working', 'inventory_promo', 'floor_activity', 'team_momentum')
    ),
    CONSTRAINT store_pulse_items_source_type_check CHECK (
        source_type IN ('call_capture', 'outcome_graph', 'floor_feed', 'inventory_system', 'kpi_rollup')
    )
);

CREATE INDEX IF NOT EXISTS ix_store_pulse_dealership_computed
    ON store_pulse_items (dealership_id, computed_at DESC)
    WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS pulse_raw_ingestion (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    industry TEXT NOT NULL,
    source_name TEXT,
    raw_title TEXT NOT NULL,
    raw_excerpt TEXT NOT NULL DEFAULT '',
    raw_url TEXT NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    used_in_item_id UUID REFERENCES market_pulse_items(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_pulse_raw_industry_fetched
    ON pulse_raw_ingestion (industry, fetched_at DESC);
