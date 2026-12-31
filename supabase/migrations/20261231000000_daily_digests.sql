-- Daily morning briefing and evening wrap-up. Idempotent; safe to re-run.
-- Requires 20261230000000_admin_portal.sql (read models and visibility helpers).
--
-- user_id NULL marks the one shared digest for admins who see all workspace data.
-- Reps and team-scoped managers each get their own rows.

CREATE TABLE IF NOT EXISTS digest_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    role_scope VARCHAR(10) NOT NULL CHECK (role_scope IN ('rep', 'manager', 'admin')),
    cadence VARCHAR(10) NOT NULL CHECK (cadence IN ('morning', 'evening')),
    timezone VARCHAR(64) NOT NULL DEFAULT 'America/New_York',
    run_hour SMALLINT NOT NULL CHECK (run_hour BETWEEN 0 AND 23),
    channels_json JSONB NOT NULL DEFAULT '["in_app"]' CHECK (
        jsonb_typeof(channels_json) = 'array'
        AND channels_json <@ '["in_app", "slack", "email"]'::jsonb),
    slack_channel_id VARCHAR(32),
    enabled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((role_scope = 'admin') = (user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_digest_schedules_user
    ON digest_schedules (org_id, user_id, cadence) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_digest_schedules_org
    ON digest_schedules (org_id, cadence) WHERE user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_digest_schedules_user ON digest_schedules (user_id);
CREATE INDEX IF NOT EXISTS idx_digest_schedules_enabled
    ON digest_schedules (timezone, run_hour) WHERE enabled;

CREATE TABLE IF NOT EXISTS daily_digests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    role_scope VARCHAR(10) NOT NULL CHECK (role_scope IN ('rep', 'manager', 'admin')),
    cadence VARCHAR(10) NOT NULL CHECK (cadence IN ('morning', 'evening')),
    digest_date DATE NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    window_end TIMESTAMPTZ NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'generating'
        CHECK (status IN ('generating', 'ready', 'delivered', 'failed')),
    metrics_json JSONB NOT NULL DEFAULT '{}',
    sections_json JSONB NOT NULL DEFAULT '[]',
    model_used VARCHAR(80),
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    -- Reps a manager digest covers. The API hides it once any of them leaves that scope.
    scope_rep_ids UUID[] NOT NULL DEFAULT '{}',
    -- Fences a slow worker out after another run takes over its claim.
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    attempts SMALLINT NOT NULL DEFAULT 1,
    CONSTRAINT uq_daily_digests_slot UNIQUE (org_id, user_id, cadence, digest_date),
    UNIQUE (id, org_id),
    CHECK ((role_scope = 'admin') = (user_id IS NULL)),
    CHECK (window_end >= window_start)
);
-- The constraint above treats NULLs as distinct, so shared digests need their own index.
CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_digests_org_slot
    ON daily_digests (org_id, cadence, digest_date) WHERE user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_daily_digests_org_user_date
    ON daily_digests (org_id, user_id, digest_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_digests_user ON daily_digests (user_id);

CREATE TABLE IF NOT EXISTS digest_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    digest_id UUID NOT NULL,
    channel VARCHAR(10) NOT NULL CHECK (channel IN ('in_app', 'slack', 'email')),
    external_ref VARCHAR(200),
    status VARCHAR(10) NOT NULL CHECK (status IN ('sent', 'failed')),
    error_message VARCHAR(500),
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (digest_id, channel),
    FOREIGN KEY (digest_id, org_id) REFERENCES daily_digests (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_digest_deliveries_org ON digest_deliveries (org_id, sent_at DESC);

-- RLS: browsers may read. Only the API writes.
ALTER TABLE digest_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE digest_deliveries ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION digest_can_read(p_org UUID, p_user UUID, p_scope TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT p_org <> 'a0000000-0000-0000-0000-000000000001'::uuid AND CASE p_scope
        WHEN 'admin' THEN p_user IS NULL AND admin_portal_sees_all(p_org)
        WHEN 'manager' THEN p_user = auth.uid() AND admin_portal_is_staff(p_org)
        WHEN 'rep' THEN p_user = auth.uid() AND EXISTS (
            SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.organization_id = p_org
              AND coalesce(p.role, 'salesrep') NOT IN
                  ('admin', 'manager', 'owner', 'salesnest-admin', 'salesnest_admin'))
        ELSE false END
$$;
REVOKE ALL ON FUNCTION digest_can_read(UUID, UUID, TEXT) FROM PUBLIC;

DO $$
DECLARE
    t TEXT;
BEGIN
    IF to_regprocedure('auth.uid()') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN; -- plain Postgres: RLS stays on with no client access
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION digest_can_read(UUID, UUID, TEXT) FROM anon;
    END IF;
    GRANT EXECUTE ON FUNCTION digest_can_read(UUID, UUID, TEXT) TO authenticated;

    FOREACH t IN ARRAY ARRAY['digest_schedules', 'daily_digests', 'digest_deliveries'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', t);
        END IF;
        EXECUTE format('REVOKE ALL ON %I FROM authenticated', t);
        EXECUTE format('DROP POLICY IF EXISTS digest_read ON %I', t);
    END LOOP;

    GRANT SELECT ON digest_schedules TO authenticated;
    -- Content goes through the API, which rechecks a manager's current scope.
    GRANT SELECT (id, org_id, user_id, role_scope, cadence, digest_date, window_start,
        window_end, status, created_at, delivered_at) ON daily_digests TO authenticated;
    GRANT SELECT (id, org_id, digest_id, channel, status, sent_at)
        ON digest_deliveries TO authenticated;

    CREATE POLICY digest_read ON digest_schedules FOR SELECT TO authenticated
        USING (digest_can_read(org_id, user_id, role_scope));
    CREATE POLICY digest_read ON daily_digests FOR SELECT TO authenticated
        USING (digest_can_read(org_id, user_id, role_scope));
    CREATE POLICY digest_read ON digest_deliveries FOR SELECT TO authenticated
        USING (EXISTS (SELECT 1 FROM daily_digests d WHERE d.id = digest_id));

    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND NOT puballtables) THEN
        FOREACH t IN ARRAY ARRAY['daily_digests', 'digest_schedules'] LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                           WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                             AND tablename = t) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
