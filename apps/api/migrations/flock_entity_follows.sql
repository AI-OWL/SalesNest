-- Flock (Deal Feed) segment 02: Track (follow) a person, company, or domain.
-- Run after deal_feed.sql. Safe to re-run. Additive only.
--
-- entity_follows replaces follows as the source of truth. The old follows table is left in
-- place, unwritten, so a rollback can switch the code back without losing older rows.
-- Following never widens what Drops a person can read; the feed scopes by user_tenant_roles first.
--
-- entity_id for 'user' is the profile UUID as lowercase text. Company and domain ids are
-- normalized free text (trimmed, single-spaced, lowercased) until a registry exists.
--
-- Rollback:
--   DROP TABLE IF EXISTS public.entity_follows;

CREATE TABLE IF NOT EXISTS public.entity_follows (
    follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, entity_type, entity_id),
    CONSTRAINT entity_follows_valid_entity_type CHECK (entity_type IN ('user', 'company', 'domain')),
    CONSTRAINT entity_follows_entity_id_length CHECK (char_length(entity_id) BETWEEN 1 AND 200),
    CONSTRAINT entity_follows_not_self CHECK (NOT (entity_type = 'user' AND entity_id = follower_id::text))
);

CREATE INDEX IF NOT EXISTS ix_entity_follows_entity ON public.entity_follows (entity_type, entity_id);

INSERT INTO public.entity_follows (follower_id, entity_type, entity_id, created_at)
SELECT follower_id, 'user', followee_id::text, created_at
FROM public.follows
WHERE follower_id <> followee_id
ON CONFLICT DO NOTHING;

COMMENT ON TABLE public.follows IS
    'Deprecated. Kept for rollback only; entity_follows is the source of truth for Track.';
