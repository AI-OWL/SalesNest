-- Flock segment 05: notifications, @handles, hashtags, reports, and soft-deleted Drops.
--
-- Additive only. The handle backfill touches every profile once; the rest is new tables,
-- nullable columns, and metadata-only defaults.
--
-- Rollback (reverse order):
--   DROP TABLE IF EXISTS reports;
--   DROP TABLE IF EXISTS post_hashtags;
--   DROP TABLE IF EXISTS notifications;
--   ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_deleted_consistent;
--   ALTER TABLE posts DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at,
--     DROP COLUMN IF EXISTS is_deleted;
--   DROP TRIGGER IF EXISTS profiles_assign_handle ON profiles;
--   DROP FUNCTION IF EXISTS flock_assign_handle();
--   DROP FUNCTION IF EXISTS flock_next_handle(TEXT, UUID);
--   DROP FUNCTION IF EXISTS flock_handle_base(TEXT, TEXT);
--   DROP INDEX IF EXISTS ux_profiles_handle;
--   ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_handle_format;
--   ALTER TABLE profiles DROP COLUMN IF EXISTS handle;

BEGIN;

-- @handles --------------------------------------------------------------------------------

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS handle TEXT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_handle_format') THEN
        ALTER TABLE profiles
            ADD CONSTRAINT profiles_handle_format CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{1,30}$');
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_profiles_handle ON profiles (handle);

-- Email prefix first (people already know it), then the name. Never empty, at most 24 chars so
-- a numeric suffix still fits the 30-char limit.
CREATE OR REPLACE FUNCTION flock_handle_base(p_email TEXT, p_full_name TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(
        nullif(
            left(
                btrim(
                    regexp_replace(
                        lower(coalesce(nullif(split_part(coalesce(p_email, ''), '@', 1), ''), p_full_name, '')),
                        '[^a-z0-9_]+', '_', 'g'
                    ),
                    '_'
                ),
                24
            ),
            ''
        ),
        'member'
    );
$$;

CREATE OR REPLACE FUNCTION flock_next_handle(p_base TEXT, p_self UUID) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
    candidate TEXT := p_base;
    n INT := 1;
BEGIN
    WHILE EXISTS (SELECT 1 FROM profiles WHERE handle = candidate AND id <> p_self) LOOP
        n := n + 1;
        candidate := p_base || n::TEXT;
    END LOOP;
    RETURN candidate;
END $$;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT id, email, full_name FROM profiles WHERE handle IS NULL ORDER BY created_at, id LOOP
        UPDATE profiles
        SET handle = flock_next_handle(flock_handle_base(r.email, r.full_name), r.id)
        WHERE id = r.id;
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION flock_assign_handle() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.handle IS NULL THEN
        NEW.handle := flock_next_handle(flock_handle_base(NEW.email, NEW.full_name), NEW.id);
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS profiles_assign_handle ON profiles;
CREATE TRIGGER profiles_assign_handle
    BEFORE INSERT ON profiles
    FOR EACH ROW EXECUTE FUNCTION flock_assign_handle();

-- Soft-deleted Drops (platform moderation) -------------------------------------------------

ALTER TABLE posts ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS deleted_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_deleted_consistent') THEN
        ALTER TABLE posts ADD CONSTRAINT posts_deleted_consistent CHECK (is_deleted = (deleted_at IS NOT NULL));
    END IF;
END $$;

-- Notifications ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    notif_type TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID NOT NULL,
    post_id UUID NULL REFERENCES posts(id) ON DELETE CASCADE,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT notifications_valid_type
        CHECK (notif_type IN ('like', 'comment', 'reply', 'share', 'mention', 'follow')),
    CONSTRAINT notifications_valid_target CHECK (target_type IN ('post', 'comment', 'user')),
    CONSTRAINT notifications_not_self CHECK (recipient_id <> actor_id),
    CONSTRAINT notifications_post_link CHECK ((target_type = 'user') = (post_id IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_notif_recipient_unread ON notifications (recipient_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS ix_notifications_recipient_created ON notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_post ON notifications (post_id);
-- Like, unlike, like again: one unread ping, not three.
CREATE UNIQUE INDEX IF NOT EXISTS ux_notifications_unread_once
    ON notifications (recipient_id, actor_id, notif_type, target_type, target_id)
    WHERE NOT is_read;

-- Hashtags ---------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS post_hashtags (
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    hashtag TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, hashtag),
    CONSTRAINT post_hashtags_format CHECK (hashtag ~ '^[a-z0-9_]{1,50}$')
);

CREATE INDEX IF NOT EXISTS ix_post_hashtags_tag ON post_hashtags (hashtag, post_id);

-- Reports ----------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL,
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    comment_id UUID NULL REFERENCES comments(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT reports_valid_target CHECK (
        (target_type = 'post' AND comment_id IS NULL) OR (target_type = 'comment' AND comment_id IS NOT NULL)
    ),
    CONSTRAINT reports_valid_status CHECK (status IN ('pending', 'reviewed', 'actioned')),
    CONSTRAINT reports_reason_length CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
    CONSTRAINT reports_reviewed_consistent CHECK ((status = 'pending') = (reviewed_at IS NULL))
);

CREATE INDEX IF NOT EXISTS ix_reports_status_created ON reports (status, created_at);
CREATE INDEX IF NOT EXISTS ix_reports_post ON reports (post_id);
CREATE INDEX IF NOT EXISTS ix_reports_comment ON reports (comment_id);
-- One open report per person per item; a repeat report is a no-op.
CREATE UNIQUE INDEX IF NOT EXISTS ux_reports_post_pending
    ON reports (reporter_id, post_id) WHERE comment_id IS NULL AND status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS ux_reports_comment_pending
    ON reports (reporter_id, comment_id) WHERE comment_id IS NOT NULL AND status = 'pending';

COMMENT ON COLUMN profiles.handle IS 'Flock @handle. Assigned on insert; mentions resolve against it.';
COMMENT ON TABLE notifications IS 'Flock social notifications. Written in the same transaction as the action.';
COMMENT ON TABLE post_hashtags IS 'Lowercased #tags parsed from sanitized_text at publish time.';
COMMENT ON TABLE reports IS 'User reports. Only platform admins (salesnest-admin) review or action them.';

COMMIT;
