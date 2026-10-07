-- Deal Feed. Dealerships are organizations. Users are profiles.
-- Cred totals are SUM(cred_ledger.delta). Do not add a running total on profiles.

CREATE TABLE IF NOT EXISTS posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    drop_type TEXT NOT NULL,
    raw_text TEXT NOT NULL,
    sanitized_text TEXT NOT NULL,
    media JSONB NOT NULL DEFAULT '[]'::jsonb,
    win_tag TEXT NOT NULL DEFAULT 'none',
    reply_audience TEXT NOT NULL DEFAULT 'floor',
    linked_deal_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    safety_status TEXT NOT NULL DEFAULT 'pending',
    reply_count INTEGER NOT NULL DEFAULT 0,
    reaction_counts JSONB NOT NULL DEFAULT '{"fire":0,"clutch":0,"learned":0}'::jsonb,
    published_at TIMESTAMPTZ,
    flagged_at TIMESTAMPTZ,
    moderated_at TIMESTAMPTZ,
    moderated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    moderation_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_posts_dealership_created ON posts (dealership_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_posts_author_created ON posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_posts_dealership_safety ON posts (dealership_id, safety_status);

CREATE TABLE IF NOT EXISTS comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    parent_comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    raw_text TEXT NOT NULL,
    sanitized_text TEXT NOT NULL,
    safety_status TEXT NOT NULL DEFAULT 'pending',
    flagged_at TIMESTAMPTZ,
    moderated_at TIMESTAMPTZ,
    moderated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    moderation_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_comments_post_created ON comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS ix_comments_dealership_safety ON comments (dealership_id, safety_status);

CREATE TABLE IF NOT EXISTS reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
    comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    reaction_type TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT reactions_one_target CHECK (
        (post_id IS NOT NULL AND comment_id IS NULL)
        OR (post_id IS NULL AND comment_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_reactions_post_user_type
    ON reactions (post_id, user_id, reaction_type) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_reactions_comment_user_type
    ON reactions (comment_id, user_id, reaction_type) WHERE comment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS follows (
    follower_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    followee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, followee_id),
    CONSTRAINT follows_not_self CHECK (follower_id <> followee_id)
);

CREATE INDEX IF NOT EXISTS ix_follows_followee ON follows (followee_id);

CREATE TABLE IF NOT EXISTS tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
    comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
    tagged_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT tags_one_target CHECK (
        (post_id IS NOT NULL AND comment_id IS NULL)
        OR (post_id IS NULL AND comment_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_tags_post ON tags (post_id);
CREATE INDEX IF NOT EXISTS ix_tags_comment ON tags (comment_id);

CREATE TABLE IF NOT EXISTS recognitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    given_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    given_to UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    reason_tag TEXT NOT NULL,
    linked_deal_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    cred_points INTEGER NOT NULL,
    note TEXT,
    client_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_recognitions_client_key UNIQUE (client_key)
);

CREATE INDEX IF NOT EXISTS ix_recognitions_dealership_created ON recognitions (dealership_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_recognitions_given_by_created ON recognitions (given_by, created_at DESC);

CREATE TABLE IF NOT EXISTS cred_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    source_type TEXT NOT NULL,
    source_id UUID,
    reason TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_cred_ledger_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS ix_cred_ledger_user_created ON cred_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS cred_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL,
    points INTEGER NOT NULL,
    CONSTRAINT uq_cred_rules_action UNIQUE (dealership_id, action_type)
);

CREATE TABLE IF NOT EXISTS feed_safety_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type TEXT NOT NULL,
    target_id UUID NOT NULL,
    input_text TEXT NOT NULL,
    output JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_feed_safety_logs_target ON feed_safety_logs (target_type, target_id);
