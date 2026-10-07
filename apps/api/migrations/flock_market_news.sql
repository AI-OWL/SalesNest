-- Market news on the Flock.
-- company_news_items: news about one organization's brand (Kia), its competitors, and the store
-- itself (dealership name + city). Industry-wide news stays in market_pulse_items.
-- posts gain one optional reference to the item a Drop shares, plus a snapshot of the card so the
-- Drop still reads the same after the item is retired.
--
-- Rollback:
--   DROP INDEX IF EXISTS ix_posts_market_news, ix_posts_company_news, ix_posts_store_pulse;
--   ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_one_news_ref,
--     DROP CONSTRAINT IF EXISTS posts_news_card_with_ref,
--     DROP COLUMN IF EXISTS news_card, DROP COLUMN IF EXISTS store_pulse_id,
--     DROP COLUMN IF EXISTS company_news_id, DROP COLUMN IF EXISTS market_news_id;
--   DROP TABLE IF EXISTS company_news_items;

CREATE TABLE IF NOT EXISTS company_news_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    lens TEXT NOT NULL,
    subject TEXT NOT NULL,
    headline TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL,
    source_name TEXT,
    published_at TIMESTAMPTZ,
    sort_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT company_news_lens_check CHECK (lens IN ('brand', 'competitor', 'local')),
    CONSTRAINT company_news_subject_present CHECK (length(btrim(subject)) BETWEEN 1 AND 200),
    CONSTRAINT company_news_headline_present CHECK (length(btrim(headline)) > 0),
    CONSTRAINT company_news_source_url_present CHECK (length(btrim(source_url)) > 0)
);

-- One copy of an article per organization; a refresh that sees it again is a no-op.
CREATE UNIQUE INDEX IF NOT EXISTS ux_company_news_org_url
    ON company_news_items (organization_id, source_url);

CREATE INDEX IF NOT EXISTS ix_company_news_org_lens_sort
    ON company_news_items (organization_id, lens, sort_at DESC, id DESC)
    WHERE removed_at IS NULL;

ALTER TABLE posts
    ADD COLUMN IF NOT EXISTS market_news_id UUID REFERENCES market_pulse_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS company_news_id UUID REFERENCES company_news_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS store_pulse_id UUID REFERENCES store_pulse_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS news_card JSONB;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_one_news_ref') THEN
        ALTER TABLE posts ADD CONSTRAINT posts_one_news_ref
            CHECK (num_nonnulls(market_news_id, company_news_id, store_pulse_id) <= 1);
    END IF;
    -- A reference always carries its snapshot. The snapshot outlives the reference (SET NULL).
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_news_card_with_ref') THEN
        ALTER TABLE posts ADD CONSTRAINT posts_news_card_with_ref
            CHECK (num_nonnulls(market_news_id, company_news_id, store_pulse_id) = 0 OR news_card IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_posts_market_news ON posts (market_news_id, created_at DESC) WHERE market_news_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_posts_company_news ON posts (company_news_id, created_at DESC) WHERE company_news_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_posts_store_pulse ON posts (store_pulse_id, created_at DESC) WHERE store_pulse_id IS NOT NULL;
