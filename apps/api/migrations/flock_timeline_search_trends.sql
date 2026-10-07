-- Flock segment 04: company/domain tags on Drops, full-text search, and Trends.
--
-- Search indexes sanitized_text only. raw_text still holds client names and must never be
-- searchable. Adding a STORED generated column rewrites posts once; run it off-peak.
--
-- Rollback (reverse order):
--   DROP INDEX IF EXISTS ix_posts_search;
--   ALTER TABLE posts DROP COLUMN IF EXISTS search_vector;
--   DROP TABLE IF EXISTS post_entity_tags;

BEGIN;

CREATE TABLE IF NOT EXISTS post_entity_tags (
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, entity_type, entity_id),
    CONSTRAINT post_entity_tags_valid_type CHECK (entity_type IN ('company', 'domain')),
    CONSTRAINT post_entity_tags_entity_length CHECK (char_length(entity_id) BETWEEN 1 AND 200)
);

-- Following matches a tracked company/domain against this; Trends groups by it.
CREATE INDEX IF NOT EXISTS ix_post_entity_tags_entity ON post_entity_tags (entity_type, entity_id);

ALTER TABLE posts
    ADD COLUMN IF NOT EXISTS search_vector TSVECTOR
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(sanitized_text, ''))) STORED;

CREATE INDEX IF NOT EXISTS ix_posts_search ON posts USING GIN (search_vector);

COMMENT ON TABLE post_entity_tags IS 'Up to 3 company/domain tags per Drop. Never a CRM client name.';
COMMENT ON COLUMN posts.search_vector IS 'Built from sanitized_text only. raw_text is never indexed.';

COMMIT;
