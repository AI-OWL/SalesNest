-- Custom Teams for admins: cohorts, assignments, audit, app notifications, idempotency.
-- Manual migration (no Alembic). Idempotent.

CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    name_normalized VARCHAR(60) NOT NULL,
    description VARCHAR(500),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    filter_snapshot JSONB,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_teams_org_name_active
    ON teams (organization_id, name_normalized)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_teams_org_updated
    ON teams (organization_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    added_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    added_source VARCHAR(32) NOT NULL DEFAULT 'manual',
    joined_team_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    removed_at TIMESTAMPTZ,
    removed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    removal_reason VARCHAR(64),
    CONSTRAINT team_members_added_source_chk
        CHECK (added_source IN ('manual', 'filter', 'suggestion', 'system'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_team_members_active
    ON team_members (team_id, user_id)
    WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_team_members_user_active
    ON team_members (user_id)
    WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_team_members_team
    ON team_members (team_id, joined_team_at DESC);

CREATE TABLE IF NOT EXISTS team_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    assignment_type VARCHAR(32) NOT NULL,
    ref_id UUID,
    title VARCHAR(256) NOT NULL,
    note VARCHAR(1000),
    due_at TIMESTAMPTZ,
    assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT team_assignments_type_chk
        CHECK (assignment_type IN ('module', 'scenario', 'course', 'custom_task'))
);

CREATE INDEX IF NOT EXISTS idx_team_assignments_team
    ON team_assignments (team_id)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_team_assignments_due
    ON team_assignments (due_at)
    WHERE deleted_at IS NULL AND due_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS team_assignment_completions (
    assignment_id UUID NOT NULL REFERENCES team_assignments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    marked_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    PRIMARY KEY (assignment_id, user_id)
);

CREATE TABLE IF NOT EXISTS team_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_events_team_created
    ON team_events (team_id, created_at DESC);

CREATE TABLE IF NOT EXISTS app_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    type VARCHAR(64) NOT NULL,
    title VARCHAR(256) NOT NULL,
    body VARCHAR(1000),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    deep_link VARCHAR(512),
    channel VARCHAR(32) NOT NULL DEFAULT 'in_app',
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    dedupe_key VARCHAR(256) NOT NULL,
    CONSTRAINT app_notifications_channel_chk
        CHECK (channel IN ('in_app', 'email', 'push'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_app_notifications_dedupe
    ON app_notifications (dedupe_key);

CREATE INDEX IF NOT EXISTS idx_app_notifications_user_created
    ON app_notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_app_notifications_user_unread
    ON app_notifications (user_id)
    WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS idempotency_keys (
    key VARCHAR(128) NOT NULL,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    endpoint VARCHAR(128) NOT NULL,
    response_status INTEGER NOT NULL,
    response_body JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (key, user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created
    ON idempotency_keys (created_at);

-- RLS defense in depth (FastAPI remains authority).
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_assignment_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_notifications_select_own ON app_notifications;
CREATE POLICY app_notifications_select_own ON app_notifications
    FOR SELECT
    USING (user_id = auth.uid());

-- DOWN (manual):
-- DROP POLICY IF EXISTS app_notifications_select_own ON app_notifications;
-- DROP TABLE IF EXISTS idempotency_keys;
-- DROP TABLE IF EXISTS app_notifications;
-- DROP TABLE IF EXISTS team_events;
-- DROP TABLE IF EXISTS team_assignment_completions;
-- DROP TABLE IF EXISTS team_assignments;
-- DROP TABLE IF EXISTS team_members;
-- DROP TABLE IF EXISTS teams;
