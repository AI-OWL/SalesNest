-- Flock segment 03: Likes, threaded Replies, and Shares.
--
-- Likes stay in `reactions` (reaction_type = 'like'); its partial unique indexes already make
-- one Like per person per Drop or Reply. Counts are read with COUNT(*); the denormalized
-- posts.reply_count / posts.reaction_counts columns are no longer read or written.
--
-- Rollback (reverse order):
--   DROP TABLE IF EXISTS shares;
--   DROP INDEX IF EXISTS ix_comments_parent;
--   ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_deleted_consistent;
--   ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_raw_text_length;
--   ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_parent_comment_id_fkey;
--   ALTER TABLE comments ADD CONSTRAINT comments_parent_comment_id_fkey
--     FOREIGN KEY (parent_comment_id) REFERENCES comments(id) ON DELETE CASCADE;
--   ALTER TABLE comments DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at,
--     DROP COLUMN IF EXISTS is_deleted;
--   Then recompute posts.reply_count / posts.reaction_counts before running older code.

BEGIN;

ALTER TABLE comments ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS deleted_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL;

-- A removed Reply keeps its children. Hard-deleting a parent (only when the whole Drop goes)
-- detaches them instead of cascading.
DO $$
DECLARE
    fk_name TEXT;
BEGIN
    SELECT c.conname INTO fk_name
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'comments'::regclass
      AND c.contype = 'f'
      AND a.attname = 'parent_comment_id';
    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE comments DROP CONSTRAINT %I', fk_name);
    END IF;
END $$;

ALTER TABLE comments
    ADD CONSTRAINT comments_parent_comment_id_fkey
    FOREIGN KEY (parent_comment_id) REFERENCES comments(id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'comments_raw_text_length') THEN
        -- NOT VALID: enforced for new rows without rescanning old Replies.
        ALTER TABLE comments
            ADD CONSTRAINT comments_raw_text_length
            CHECK (char_length(raw_text) > 0 AND char_length(raw_text) <= 2000) NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'comments_deleted_consistent') THEN
        ALTER TABLE comments
            ADD CONSTRAINT comments_deleted_consistent
            CHECK (is_deleted = (deleted_at IS NOT NULL));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_comments_parent ON comments (parent_comment_id);

CREATE TABLE IF NOT EXISTS shares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    sharer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    quote_comment TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT one_share_per_user_per_post UNIQUE (post_id, sharer_id),
    CONSTRAINT shares_quote_length
        CHECK (quote_comment IS NULL OR (char_length(quote_comment) > 0 AND char_length(quote_comment) <= 500))
);

CREATE INDEX IF NOT EXISTS ix_shares_sharer_created ON shares (sharer_id, created_at DESC);

COMMENT ON TABLE shares IS 'A pointer to a Drop. Never a copy of its content.';
COMMENT ON COLUMN posts.reply_count IS 'Deprecated: Reply counts are read with COUNT(*) on comments.';
COMMENT ON COLUMN posts.reaction_counts IS 'Deprecated: mark counts are read with COUNT(*) on reactions.';

COMMIT;
