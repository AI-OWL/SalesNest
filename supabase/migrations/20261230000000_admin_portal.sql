-- Admin portal schema. Idempotent; safe to re-run.
--
-- Reused tables: teams, team_members, audit_logs (extended below).
-- practice_sessions, real_calls, call_scores and knowledge_connectors are read models kept
-- current by triggers from training_sessions, session_scores, session_report_cards,
-- unified_sessions, workspace_connections and workspace_user_connections. They carry org_id
-- for Realtime filters and leave out transcripts, credentials and manager notes.

-- ---------------------------------------------------------------------------
-- 0. RLS below trusts profiles.role, so browser sessions must not be able to change it.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION admin_portal_guard_profile() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF current_user NOT IN ('authenticated', 'anon') THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
        IF NEW.id IS DISTINCT FROM auth.uid()
           OR NEW.organization_id IS NOT NULL
           OR coalesce(NEW.role, 'salesrep') NOT IN ('salesrep', 'admin')
           OR coalesce((to_jsonb(NEW)->>'is_platform_admin')::boolean, false) THEN
            RAISE EXCEPTION 'Profile role and organization are managed by the server'
                USING ERRCODE = '42501';
        END IF;
    ELSIF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR (to_jsonb(NEW)->'is_platform_admin') IS DISTINCT FROM (to_jsonb(OLD)->'is_platform_admin') THEN
        RAISE EXCEPTION 'Profile role and organization are managed by the server'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_admin_portal_guard_profile ON profiles;
CREATE TRIGGER trg_admin_portal_guard_profile BEFORE INSERT OR UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION admin_portal_guard_profile();

-- ---------------------------------------------------------------------------
-- 1. Existing tables
-- ---------------------------------------------------------------------------
ALTER TABLE teams ADD COLUMN IF NOT EXISTS org_id UUID
    GENERATED ALWAYS AS (organization_id) STORED;
CREATE INDEX IF NOT EXISTS idx_teams_org_id ON teams (org_id);

ALTER TABLE team_members ADD COLUMN IF NOT EXISTS org_id UUID
    REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS role VARCHAR(16) NOT NULL DEFAULT 'member';
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS visibility_scope VARCHAR(16) NOT NULL
    DEFAULT 'personal_only';
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_role_chk;
ALTER TABLE team_members ADD CONSTRAINT team_members_role_chk
    CHECK (role IN ('member', 'lead', 'manager'));
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_visibility_chk;
ALTER TABLE team_members ADD CONSTRAINT team_members_visibility_chk
    CHECK (visibility_scope IN ('all_data', 'team_only', 'personal_only'));
UPDATE team_members m SET org_id = t.organization_id FROM teams t
    WHERE t.id = m.team_id AND m.org_id IS DISTINCT FROM t.organization_id;
ALTER TABLE team_members ALTER COLUMN org_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_team_members_org_user ON team_members (org_id, user_id)
    WHERE removed_at IS NULL;

CREATE OR REPLACE FUNCTION admin_portal_team_member_org() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    SELECT organization_id INTO NEW.org_id FROM teams WHERE id = NEW.team_id;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_admin_portal_team_member_org ON team_members;
CREATE TRIGGER trg_admin_portal_team_member_org BEFORE INSERT OR UPDATE OF team_id, org_id
    ON team_members FOR EACH ROW EXECUTE FUNCTION admin_portal_team_member_org();

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS org_id UUID
    REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs (org_id, created_at DESC);
-- Older rows stay unscoped: the actor may have moved orgs since, so guessing could leak.
CREATE OR REPLACE FUNCTION admin_portal_audit_org() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    actor_org UUID;
    actor_role TEXT;
    active_org TEXT := nullif(current_setting('app.current_org_id', true), '');
BEGIN
    IF NEW.org_id IS NOT NULL OR NEW.actor_profile_id IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT organization_id, role INTO actor_org, actor_role
    FROM profiles WHERE id = NEW.actor_profile_id;
    IF actor_org IS NULL OR actor_role NOT IN ('owner', 'admin', 'manager', 'salesrep') THEN
        RETURN NEW; -- platform staff actions never enter a tenant feed
    END IF;
    NEW.org_id := actor_org;
    IF active_org IS NOT NULL AND active_org <> actor_org::text AND EXISTS (
        SELECT 1 FROM user_tenant_roles r
        WHERE r.user_id = NEW.actor_profile_id AND r.tenant_id::text = active_org
    ) THEN
        NEW.org_id := active_org::uuid;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_admin_portal_audit_org ON audit_logs;
CREATE TRIGGER trg_admin_portal_audit_org BEFORE INSERT ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION admin_portal_audit_org();

-- ---------------------------------------------------------------------------
-- 2. New tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_settings (
    org_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    defaults JSONB NOT NULL DEFAULT '{}',
    routing_rules JSONB NOT NULL DEFAULT '{}',
    privacy_rules JSONB NOT NULL DEFAULT '{}',
    roleplay_settings JSONB NOT NULL DEFAULT '{}',
    automation_rules JSONB NOT NULL DEFAULT '{}',
    saved_reports JSONB NOT NULL DEFAULT '[]',
    updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scorecards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(1000),
    call_type VARCHAR(60),
    tags TEXT[] NOT NULL DEFAULT '{}',
    pass_score INTEGER NOT NULL DEFAULT 70 CHECK (pass_score BETWEEN 0 AND 100),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, org_id)
);
CREATE INDEX IF NOT EXISTS idx_scorecards_org_updated ON scorecards (org_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS scorecard_criteria (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    scorecard_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(1000),
    weight NUMERIC(6, 2) NOT NULL DEFAULT 1 CHECK (weight > 0 AND weight <= 100),
    tags TEXT[] NOT NULL DEFAULT '{}',
    skill_key VARCHAR(32) CHECK (skill_key IN
        ('discovery', 'listening', 'value', 'objection_handling', 'closing')),
    position INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (scorecard_id, org_id) REFERENCES scorecards (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_scorecard_criteria_card ON scorecard_criteria (scorecard_id, position);
CREATE INDEX IF NOT EXISTS idx_scorecard_criteria_org ON scorecard_criteria (org_id);

CREATE TABLE IF NOT EXISTS knowledge_connectors (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(60) NOT NULL,
    auth_mode VARCHAR(16) NOT NULL CHECK (auth_mode IN ('personal_oauth', 'workspace')),
    status VARCHAR(32) NOT NULL,
    last_synced_at TIMESTAMPTZ,
    last_sync_status VARCHAR(32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_knowledge_connectors_org ON knowledge_connectors (org_id, provider);

CREATE TABLE IF NOT EXISTS ai_roleplay_bots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(1000),
    call_type VARCHAR(60),
    difficulty VARCHAR(10) NOT NULL DEFAULT 'medium'
        CHECK (difficulty IN ('easy', 'medium', 'hard')),
    privacy_mode VARCHAR(10) NOT NULL DEFAULT 'private'
        CHECK (privacy_mode IN ('private', 'public')),
    language VARCHAR(10) NOT NULL DEFAULT 'en',
    persona_config JSONB NOT NULL DEFAULT '{}',
    grounding_doc_ids TEXT[] NOT NULL DEFAULT '{}',
    pack_name VARCHAR(80),
    parent_bot_id UUID REFERENCES ai_roleplay_bots(id) ON DELETE SET NULL,
    -- The playable Training Hub scenario this bot is published as.
    scenario_id UUID REFERENCES playground_scenarios(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_ai_roleplay_bots_org ON ai_roleplay_bots (org_id, updated_at DESC)
    WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ai_roleplay_bots_scenario ON ai_roleplay_bots (scenario_id);

CREATE TABLE IF NOT EXISTS practice_sessions (
    id UUID PRIMARY KEY REFERENCES training_sessions(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title VARCHAR(255),
    call_type VARCHAR(60) NOT NULL DEFAULT 'practice',
    scenario_id TEXT,
    status VARCHAR(32) NOT NULL,
    gradeable BOOLEAN NOT NULL DEFAULT false,
    occurred_at TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_practice_sessions_org_at ON practice_sessions (org_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_sessions_rep_at ON practice_sessions (rep_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS real_calls (
    id UUID PRIMARY KEY, -- unified_sessions.id, or training_sessions.id for uploads
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    source VARCHAR(16) NOT NULL CHECK (source IN ('captured', 'uploaded')),
    client_name VARCHAR(255),
    channel VARCHAR(50),
    provider VARCHAR(50),
    call_type VARCHAR(60) NOT NULL DEFAULT 'real_call',
    state VARCHAR(32) NOT NULL,
    analyzed BOOLEAN NOT NULL DEFAULT false,
    outcome VARCHAR(40),
    summary TEXT,
    occurred_at TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_real_calls_org_at ON real_calls (org_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_real_calls_rep_at ON real_calls (rep_id, occurred_at DESC);

-- One five-skill rubric shared by practice sessions and real calls.
CREATE TABLE IF NOT EXISTS call_scores (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    practice_session_id UUID UNIQUE REFERENCES practice_sessions(id) ON DELETE CASCADE,
    real_call_id UUID UNIQUE REFERENCES real_calls(id) ON DELETE CASCADE,
    overall SMALLINT CHECK (overall BETWEEN 0 AND 100),
    discovery SMALLINT CHECK (discovery BETWEEN 0 AND 100),
    listening SMALLINT CHECK (listening BETWEEN 0 AND 100),
    value SMALLINT CHECK (value BETWEEN 0 AND 100),
    objection_handling SMALLINT CHECK (objection_handling BETWEEN 0 AND 100),
    closing SMALLINT CHECK (closing BETWEEN 0 AND 100),
    objections JSONB NOT NULL DEFAULT '[]',
    moments JSONB NOT NULL DEFAULT '[]',
    scored_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(practice_session_id, real_call_id) = 1)
);
CREATE INDEX IF NOT EXISTS idx_call_scores_org_rep ON call_scores (org_id, rep_id);

CREATE TABLE IF NOT EXISTS drill_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    bot_id UUID REFERENCES ai_roleplay_bots(id) ON DELETE CASCADE,
    skill_id VARCHAR(32) CHECK (skill_id IN
        ('discovery', 'listening', 'value', 'objection_handling', 'closing')),
    scenario_id UUID REFERENCES playground_scenarios(id) ON DELETE SET NULL,
    source_type VARCHAR(20) NOT NULL DEFAULT 'manual'
        CHECK (source_type IN ('manual', 'coaching_moment', 'micro_drill', 'kota')),
    source_call_id UUID REFERENCES real_calls(id) ON DELETE SET NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'assigned'
        CHECK (status IN ('assigned', 'completed', 'cancelled')),
    note VARCHAR(500),
    due_at TIMESTAMPTZ,
    assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (bot_id IS NOT NULL OR skill_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_drill_assignments_org ON drill_assignments (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_drill_assignments_rep ON drill_assignments (rep_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_drill_assignments_open
    ON drill_assignments (rep_id, scenario_id) WHERE status = 'assigned';
CREATE UNIQUE INDEX IF NOT EXISTS uq_drill_assignments_trigger
    ON drill_assignments (source_call_id) WHERE source_type = 'micro_drill';

CREATE TABLE IF NOT EXISTS kota_threads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    mode VARCHAR(10) NOT NULL DEFAULT 'ask' CHECK (mode IN ('ask', 'create')),
    is_shared BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, org_id)
);
CREATE INDEX IF NOT EXISTS idx_kota_threads_org_user ON kota_threads (org_id, user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_kota_threads_shared ON kota_threads (org_id, updated_at DESC)
    WHERE is_shared;

CREATE TABLE IF NOT EXISTS kota_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    thread_id UUID NOT NULL,
    role VARCHAR(10) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]',
    draft JSONB,
    model VARCHAR(80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY (thread_id, org_id) REFERENCES kota_threads (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_kota_messages_thread ON kota_messages (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_kota_messages_org ON kota_messages (org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS kota_automations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    prompt VARCHAR(2000) NOT NULL,
    cadence VARCHAR(10) NOT NULL CHECK (cadence IN ('daily', 'weekly')),
    enabled BOOLEAN NOT NULL DEFAULT true,
    thread_id UUID REFERENCES kota_threads(id) ON DELETE SET NULL,
    next_run_at TIMESTAMPTZ NOT NULL,
    last_run_at TIMESTAMPTZ,
    last_error VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kota_automations_org ON kota_automations (org_id, user_id);
CREATE INDEX IF NOT EXISTS idx_kota_automations_due ON kota_automations (next_run_at) WHERE enabled;

CREATE TABLE IF NOT EXISTS precall_briefs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    meeting_title VARCHAR(500) NOT NULL,
    meeting_at TIMESTAMPTZ NOT NULL,
    brief JSONB NOT NULL,
    model VARCHAR(80),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (org_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_precall_briefs_org_at ON precall_briefs (org_id, meeting_at);

-- ---------------------------------------------------------------------------
-- 3. Read-model sync
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION admin_portal_num(v JSONB) RETURNS NUMERIC
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(v) = 'number' THEN (v #>> '{}')::numeric END
$$;

CREATE OR REPLACE FUNCTION admin_portal_arr(v JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(v) = 'array' THEN v ELSE '[]'::jsonb END
$$;

CREATE OR REPLACE FUNCTION admin_portal_score(v NUMERIC) RETURNS SMALLINT
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN v IS NULL THEN NULL ELSE greatest(0, least(100, round(v)))::smallint END
$$;

-- Maps report-card labels and call-analysis keys onto the five shared skills.
CREATE OR REPLACE FUNCTION admin_portal_skills(dims JSONB, ten_scale BOOLEAN) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(jsonb_object_agg(skill, score), '{}'::jsonb) FROM (
        SELECT skill, max(admin_portal_score(
            CASE WHEN ten_scale AND raw <= 10 THEN raw * 10 ELSE raw END)) AS score
        FROM (
            SELECT CASE replace(lower(trim(coalesce(d->>'key', d->>'label', ''))), ' ', '_')
                WHEN 'discovery' THEN 'discovery'
                WHEN 'needs_discovery' THEN 'discovery'
                WHEN 'active_listening' THEN 'listening'
                WHEN 'listening' THEN 'listening'
                WHEN 'talk_listen' THEN 'listening'
                WHEN 'rapport' THEN 'listening'
                WHEN 'value' THEN 'value'
                WHEN 'value_articulation' THEN 'value'
                WHEN 'pitch_clarity' THEN 'value'
                WHEN 'clarity' THEN 'value'
                WHEN 'objection_handling' THEN 'objection_handling'
                WHEN 'objections' THEN 'objection_handling'
                WHEN 'closing' THEN 'closing'
            END AS skill, admin_portal_num(d->'score') AS raw
            FROM jsonb_array_elements(admin_portal_arr(dims)) d
        ) x WHERE skill IS NOT NULL AND raw IS NOT NULL GROUP BY skill
    ) y
$$;

CREATE OR REPLACE FUNCTION admin_portal_objections(v JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'objection', left(o->>'objection', 300),
        'overcome', CASE WHEN jsonb_typeof(o->'overcome') = 'boolean' THEN o->'overcome' END)), '[]')
    FROM (SELECT o FROM jsonb_array_elements(admin_portal_arr(v)) o
          WHERE jsonb_typeof(o) = 'object' AND coalesce(trim(o->>'objection'), '') <> ''
          LIMIT 20) s
$$;

CREATE OR REPLACE FUNCTION admin_portal_moments(v JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'type', m->>'type', 'label', left(m->>'label', 120),
        'quote', left(m->>'quote', 300), 'note', left(m->>'coaching_note', 400))), '[]')
    FROM (SELECT m FROM jsonb_array_elements(admin_portal_arr(v)) m
          WHERE jsonb_typeof(m) = 'object' AND m->>'type' IN ('win', 'miss') LIMIT 8) s
$$;

CREATE OR REPLACE FUNCTION admin_portal_put_score(
    p_id UUID, p_org UUID, p_rep UUID, p_real BOOLEAN, p_overall SMALLINT,
    p_skills JSONB, p_objections JSONB, p_moments JSONB
) RETURNS void LANGUAGE sql AS $$
    INSERT INTO call_scores AS c (id, org_id, rep_id, practice_session_id, real_call_id, overall,
        discovery, listening, value, objection_handling, closing, objections, moments)
    VALUES (p_id, p_org, p_rep,
        CASE WHEN p_real THEN NULL ELSE p_id END, CASE WHEN p_real THEN p_id END, p_overall,
        (p_skills->>'discovery')::smallint, (p_skills->>'listening')::smallint,
        (p_skills->>'value')::smallint, (p_skills->>'objection_handling')::smallint,
        (p_skills->>'closing')::smallint, p_objections, p_moments)
    ON CONFLICT (id) DO UPDATE SET org_id = EXCLUDED.org_id, rep_id = EXCLUDED.rep_id,
        overall = EXCLUDED.overall, discovery = EXCLUDED.discovery,
        listening = EXCLUDED.listening, value = EXCLUDED.value,
        objection_handling = EXCLUDED.objection_handling, closing = EXCLUDED.closing,
        objections = EXCLUDED.objections, moments = EXCLUDED.moments, scored_at = now()
    WHERE (c.org_id, c.overall, c.discovery, c.listening, c.value, c.objection_handling,
           c.closing, c.objections, c.moments)
        IS DISTINCT FROM (EXCLUDED.org_id, EXCLUDED.overall, EXCLUDED.discovery,
           EXCLUDED.listening, EXCLUDED.value, EXCLUDED.objection_handling,
           EXCLUDED.closing, EXCLUDED.objections, EXCLUDED.moments)
$$;

CREATE OR REPLACE FUNCTION admin_portal_sync_training(p_id UUID) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    r RECORD;
    meta JSONB;
    dims JSONB;
    skills JSONB;
    total SMALLINT;
    ok BOOLEAN;
    at TIMESTAMPTZ;
    kind TEXT;
    objs JSONB;
    moms JSONB;
BEGIN
    SELECT t.id, t.user_id, t.status, t.started_at, t.completed_at, t.duration_seconds,
           t.metadata::jsonb AS meta, p.organization_id AS org,
           s.overall_score AS s_overall, s.objection_handling_score AS s_obj,
           s.feedback::jsonb AS feedback,
           c.overall_score AS c_overall, c.scenario_title, c.duration_seconds AS c_dur,
           c.metrics_json::jsonb AS metrics, c.growth_insights_json::jsonb AS growth,
           c.highlights_json::jsonb AS highlights, c.summary_paragraph
    INTO r
    FROM training_sessions t
    JOIN profiles p ON p.id = t.user_id
    LEFT JOIN session_scores s ON s.session_id = t.id
    LEFT JOIN session_report_cards c ON c.session_id = t.id
    WHERE t.id = p_id;
    IF NOT FOUND OR r.org IS NULL OR r.org = 'a0000000-0000-0000-0000-000000000001' THEN
        DELETE FROM practice_sessions WHERE id = p_id;
        DELETE FROM real_calls WHERE id = p_id AND source = 'uploaded';
        RETURN;
    END IF;

    meta := CASE WHEN jsonb_typeof(r.meta) = 'object' THEN r.meta ELSE '{}' END;
    at := coalesce(r.completed_at, r.started_at);
    ok := r.status = 'completed' AND coalesce(meta->>'evaluation_status', 'gradeable')
        NOT IN ('incomplete', 'evaluation_unavailable');
    total := admin_portal_score(coalesce(r.s_overall, r.c_overall));
    dims := admin_portal_arr(r.metrics);
    IF dims = '[]'::jsonb THEN dims := admin_portal_arr(r.growth->'skill_radar'); END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(dims) d
               WHERE d->>'insight' = 'Not enough transcript to score precisely.') THEN
        dims := '[]';
    END IF;
    skills := admin_portal_skills(dims, false);
    IF NOT skills ? 'objection_handling' AND r.s_obj IS NOT NULL THEN
        skills := skills || jsonb_build_object('objection_handling', admin_portal_score(r.s_obj));
    END IF;
    objs := admin_portal_objections(r.feedback->'objections'->'details');
    moms := admin_portal_moments(r.highlights);

    IF meta->>'mode' = 'uploaded_call' THEN
        DELETE FROM practice_sessions WHERE id = p_id;
        INSERT INTO real_calls AS x (id, org_id, rep_id, source, client_name, channel, call_type,
            state, analyzed, summary, occurred_at, duration_seconds)
        VALUES (p_id, r.org, r.user_id, 'uploaded', left(meta->>'prospect_name', 255), 'upload',
            left(coalesce(nullif(meta->>'call_type', ''), 'uploaded'), 60), r.status,
            ok AND total IS NOT NULL, left(r.summary_paragraph, 1000), at,
            nullif(coalesce(r.duration_seconds, r.c_dur), 0))
        ON CONFLICT (id) DO UPDATE SET org_id = EXCLUDED.org_id, client_name = EXCLUDED.client_name,
            call_type = EXCLUDED.call_type, state = EXCLUDED.state, analyzed = EXCLUDED.analyzed,
            summary = EXCLUDED.summary, occurred_at = EXCLUDED.occurred_at,
            duration_seconds = EXCLUDED.duration_seconds, updated_at = clock_timestamp();
        IF ok AND total IS NOT NULL THEN
            PERFORM admin_portal_put_score(p_id, r.org, r.user_id, true, total, skills, objs, moms);
        ELSE
            DELETE FROM call_scores WHERE id = p_id;
        END IF;
        RETURN;
    END IF;

    DELETE FROM real_calls WHERE id = p_id AND source = 'uploaded';
    SELECT b.call_type INTO kind FROM ai_roleplay_bots b
        WHERE b.scenario_id::text = meta->>'scenario_id' AND b.org_id = r.org LIMIT 1;
    kind := left(coalesce(nullif(meta->>'call_type', ''), nullif(kind, ''),
        CASE WHEN meta->>'mode' IN ('hatch_module_assessment', 'lms_module_roleplay') THEN 'assessment'
             WHEN meta->>'mode' = 'hatch_module_practice' THEN 'course_practice' END,
        nullif(meta->>'call_direction', ''), 'practice'), 60);

    INSERT INTO practice_sessions (id, org_id, rep_id, title, call_type, scenario_id, status,
        gradeable, occurred_at, duration_seconds)
    VALUES (p_id, r.org, r.user_id,
        left(coalesce(nullif(meta->>'scenario_title', ''), nullif(r.scenario_title, ''),
            nullif(meta->>'title', ''), nullif(meta->>'module_title', '')), 255),
        kind, meta->>'scenario_id', left(r.status, 32), ok, at,
        nullif(coalesce(r.duration_seconds, r.c_dur), 0))
    ON CONFLICT (id) DO UPDATE SET org_id = EXCLUDED.org_id, rep_id = EXCLUDED.rep_id,
        title = EXCLUDED.title, call_type = EXCLUDED.call_type,
        scenario_id = EXCLUDED.scenario_id, status = EXCLUDED.status,
        gradeable = EXCLUDED.gradeable, occurred_at = EXCLUDED.occurred_at,
        duration_seconds = EXCLUDED.duration_seconds, updated_at = clock_timestamp();

    IF ok AND total IS NOT NULL THEN
        PERFORM admin_portal_put_score(p_id, r.org, r.user_id, false, total, skills, objs, moms);
    ELSE
        DELETE FROM call_scores WHERE id = p_id;
    END IF;
    IF ok AND meta->>'scenario_id' IS NOT NULL THEN
        UPDATE drill_assignments SET status = 'completed', completed_at = at
        WHERE rep_id = r.user_id AND status = 'assigned' AND org_id = r.org
          AND scenario_id::text = meta->>'scenario_id' AND created_at <= at;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_portal_sync_call(p_id UUID) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    u RECORD;
    a JSONB;
    c JSONB;
    skills JSONB;
    total NUMERIC;
    ok BOOLEAN;
BEGIN
    SELECT id, organization_id, sales_rep_id, client_name, channel, provider, state::text AS state,
           ai_analysis::jsonb AS a, started_at, ended_at, created_at
    INTO u FROM unified_sessions WHERE id = p_id;
    IF NOT FOUND THEN
        DELETE FROM real_calls WHERE id = p_id AND source = 'captured';
        RETURN;
    END IF;
    a := CASE WHEN jsonb_typeof(u.a) = 'object' THEN u.a ELSE '{}' END;
    c := CASE WHEN jsonb_typeof(a->'rep_coaching') = 'object' AND a->'rep_coaching' <> '{}'
              THEN a->'rep_coaching' ELSE a END;
    skills := admin_portal_skills(c->'dimension_scores', true);
    total := admin_portal_num(c->'overall_score');
    IF total <= 10 THEN total := total * 10; END IF;
    -- Same rule as is_analyzed() in analytics_v2/overview_kpis.py.
    ok := u.state IN ('PENDING_REP_REVIEW', 'RELEASED_TO_ADMIN')
        AND NOT a ? 'capture_failure'
        AND position('OPENAI_API_KEY' IN coalesce(c->>'summary', '')) = 0
        AND (coalesce(total, 0) <> 0 OR skills <> '{}');
    IF coalesce(total, 0) = 0 THEN
        SELECT avg(value::numeric) INTO total FROM jsonb_each_text(skills);
    END IF;

    INSERT INTO real_calls (id, org_id, rep_id, source, client_name, channel, provider, call_type,
        state, analyzed, outcome, summary, occurred_at, duration_seconds)
    VALUES (u.id, u.organization_id, u.sales_rep_id, 'captured', u.client_name, u.channel,
        u.provider,
        left(lower(coalesce(nullif(a->>'call_type', ''),
            nullif(a->'meeting_summary'->>'call_type', ''), nullif(u.channel, ''), 'real_call')), 60),
        u.state, ok,
        left(lower(coalesce(a->'meeting_summary'->>'call_outcome', c->>'call_outcome')), 40),
        CASE WHEN ok THEN left(coalesce(a->'admin_coaching'->>'summary', c->>'summary'), 1000) END,
        coalesce(u.started_at, u.created_at),
        CASE WHEN u.ended_at > u.started_at
             THEN extract(epoch FROM u.ended_at - u.started_at)::int END)
    ON CONFLICT (id) DO UPDATE SET org_id = EXCLUDED.org_id, rep_id = EXCLUDED.rep_id,
        client_name = EXCLUDED.client_name, channel = EXCLUDED.channel,
        provider = EXCLUDED.provider, call_type = EXCLUDED.call_type, state = EXCLUDED.state,
        analyzed = EXCLUDED.analyzed, outcome = EXCLUDED.outcome, summary = EXCLUDED.summary,
        occurred_at = EXCLUDED.occurred_at, duration_seconds = EXCLUDED.duration_seconds,
        updated_at = clock_timestamp();
    IF ok THEN
        PERFORM admin_portal_put_score(u.id, u.organization_id, u.sales_rep_id, true,
            admin_portal_score(total), skills,
            admin_portal_objections(c->'objection_handling'->'objections'),
            admin_portal_moments(c->'key_moments'));
    ELSE
        DELETE FROM call_scores WHERE id = u.id;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_portal_sync_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    -- A failed mirror write must never fail the session or call that caused it.
    BEGIN
        IF TG_TABLE_NAME = 'training_sessions' THEN
            IF TG_OP = 'DELETE' THEN
                DELETE FROM real_calls WHERE id = OLD.id AND source = 'uploaded';
            ELSE
                PERFORM admin_portal_sync_training(NEW.id);
            END IF;
        ELSIF TG_TABLE_NAME IN ('session_scores', 'session_report_cards') THEN
            PERFORM admin_portal_sync_training(
                CASE WHEN TG_OP = 'DELETE' THEN OLD.session_id ELSE NEW.session_id END);
        ELSIF TG_TABLE_NAME = 'unified_sessions' THEN
            PERFORM admin_portal_sync_call(CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END);
        ELSIF TG_TABLE_NAME IN ('workspace_connections', 'workspace_user_connections') THEN
            IF TG_OP = 'DELETE' THEN
                DELETE FROM knowledge_connectors WHERE id = OLD.id;
            ELSE
                INSERT INTO knowledge_connectors AS k (id, org_id, owner_id, provider, auth_mode,
                    status, last_synced_at, last_sync_status, created_at)
                VALUES (NEW.id, NEW.organization_id, (to_jsonb(NEW)->>'profile_id')::uuid,
                    NEW.provider,
                    CASE WHEN TG_TABLE_NAME = 'workspace_connections' THEN 'workspace'
                         ELSE 'personal_oauth' END,
                    NEW.status, NEW.last_sync_at, NEW.last_sync_status,
                    coalesce(NEW.created_at, now()))
                ON CONFLICT (id) DO UPDATE SET org_id = EXCLUDED.org_id,
                    provider = EXCLUDED.provider, status = EXCLUDED.status,
                    last_synced_at = EXCLUDED.last_synced_at,
                    last_sync_status = EXCLUDED.last_sync_status, updated_at = clock_timestamp()
                WHERE (k.org_id, k.provider, k.status, k.last_synced_at, k.last_sync_status)
                    IS DISTINCT FROM (EXCLUDED.org_id, EXCLUDED.provider, EXCLUDED.status,
                        EXCLUDED.last_synced_at, EXCLUDED.last_sync_status);
            END IF;
        ELSIF TG_TABLE_NAME = 'team_invitations' THEN
            -- team_invitations holds tokens, so invites reach Realtime through the audit feed.
            INSERT INTO audit_logs (id, org_id, actor_profile_id, target_profile_id, action,
                metadata, created_at)
            VALUES (gen_random_uuid(), NEW.organization_id, NEW.invited_by_id, NEW.accepted_by_id,
                'invite.' || CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE NEW.status END,
                jsonb_build_object('email', NEW.email, 'role', NEW.role), now());
        ELSIF TG_TABLE_NAME = 'profiles' THEN
            UPDATE practice_sessions SET org_id = NEW.organization_id, updated_at = now()
                WHERE rep_id = NEW.id AND NEW.organization_id IS NOT NULL;
            UPDATE real_calls SET org_id = NEW.organization_id, updated_at = now()
                WHERE rep_id = NEW.id AND source = 'uploaded' AND NEW.organization_id IS NOT NULL;
            UPDATE call_scores c SET org_id = NEW.organization_id
                WHERE c.rep_id = NEW.id AND NEW.organization_id IS NOT NULL
                  AND (c.practice_session_id IS NOT NULL OR EXISTS (
                      SELECT 1 FROM real_calls x WHERE x.id = c.real_call_id AND x.source = 'uploaded'));
            IF NEW.organization_id IS NULL THEN
                DELETE FROM practice_sessions WHERE rep_id = NEW.id;
                DELETE FROM real_calls WHERE rep_id = NEW.id AND source = 'uploaded';
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'admin portal sync skipped on %: %', TG_TABLE_NAME, SQLERRM;
    END;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_portal_sync ON training_sessions;
CREATE TRIGGER trg_admin_portal_sync
    AFTER INSERT OR DELETE OR UPDATE OF status, completed_at, duration_seconds, user_id
    ON training_sessions FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync_upd ON training_sessions;
CREATE TRIGGER trg_admin_portal_sync_upd AFTER UPDATE OF metadata ON training_sessions
    FOR EACH ROW WHEN (NEW.status = 'completed' AND OLD.status = NEW.status AND
        (OLD.metadata::jsonb->>'evaluation_status') IS DISTINCT FROM
        (NEW.metadata::jsonb->>'evaluation_status'))
    EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON session_scores;
CREATE TRIGGER trg_admin_portal_sync AFTER INSERT OR UPDATE OR DELETE
    ON session_scores FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON session_report_cards;
CREATE TRIGGER trg_admin_portal_sync AFTER INSERT OR UPDATE OR DELETE
    ON session_report_cards FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON unified_sessions;
CREATE TRIGGER trg_admin_portal_sync
    AFTER INSERT OR DELETE OR UPDATE OF state, ai_analysis, client_name, started_at, ended_at,
        sales_rep_id
    ON unified_sessions FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON workspace_connections;
CREATE TRIGGER trg_admin_portal_sync AFTER INSERT OR UPDATE OR DELETE
    ON workspace_connections FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON workspace_user_connections;
CREATE TRIGGER trg_admin_portal_sync AFTER INSERT OR UPDATE OR DELETE
    ON workspace_user_connections FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON team_invitations;
CREATE TRIGGER trg_admin_portal_sync AFTER INSERT
    ON team_invitations FOR EACH ROW EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync_upd ON team_invitations;
CREATE TRIGGER trg_admin_portal_sync_upd AFTER UPDATE OF status ON team_invitations
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION admin_portal_sync_trigger();
DROP TRIGGER IF EXISTS trg_admin_portal_sync ON profiles;
CREATE TRIGGER trg_admin_portal_sync AFTER UPDATE OF organization_id ON profiles
    FOR EACH ROW WHEN (OLD.organization_id IS DISTINCT FROM NEW.organization_id)
    EXECUTE FUNCTION admin_portal_sync_trigger();

-- Backfill. ponytail: row-by-row in one transaction; batch it past ~100k sessions.
SELECT count(admin_portal_sync_training(id)) FROM training_sessions;
SELECT count(admin_portal_sync_call(id)) FROM unified_sessions;
INSERT INTO knowledge_connectors (id, org_id, owner_id, provider, auth_mode, status,
    last_synced_at, last_sync_status, created_at)
SELECT id, organization_id, NULL::uuid, provider, 'workspace', status, last_sync_at,
    last_sync_status, coalesce(created_at, now()) FROM workspace_connections
UNION ALL
SELECT id, organization_id, profile_id, provider, 'personal_oauth', status, last_sync_at,
    last_sync_status, coalesce(created_at, now()) FROM workspace_user_connections
ON CONFLICT (id) DO NOTHING;

REVOKE ALL ON FUNCTION admin_portal_sync_training(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_portal_sync_call(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_portal_sync_trigger() FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_portal_put_score(UUID, UUID, UUID, BOOLEAN, SMALLINT, JSONB, JSONB, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_portal_team_member_org() FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_portal_audit_org() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4. RLS: staff of the org may read. Only the API writes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION admin_portal_is_staff(p_org UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT p_org <> 'a0000000-0000-0000-0000-000000000001'::uuid AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = auth.uid() AND p.role IN ('admin', 'manager', 'owner')
          AND (p.organization_id = p_org
               OR EXISTS (SELECT 1 FROM user_tenant_roles r
                          WHERE r.user_id = p.id AND r.tenant_id = p_org
                            AND r.role IN ('manager', 'owner')))
    )
$$;

-- Mirrors visible_reps() in app/features/admin_portal/service.py.
CREATE OR REPLACE FUNCTION admin_portal_can_see(p_org UUID, p_rep UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    -- A restriction outlives its membership or team, so leaving a team can't widen access.
    -- Only removal_reason 'access_reset' lifts it.
    WITH mine AS (
        SELECT m.team_id, CASE WHEN m.removed_at IS NULL AND t.archived_at IS NULL
            THEN m.visibility_scope ELSE 'personal_only' END AS visibility_scope
        FROM team_members m JOIN teams t ON t.id = m.team_id
        WHERE m.org_id = p_org AND m.user_id = auth.uid()
          AND ((m.removed_at IS NULL AND t.archived_at IS NULL)
               OR (m.role = 'manager' AND m.visibility_scope <> 'all_data'
                   AND m.removal_reason IS DISTINCT FROM 'access_reset'))
    )
    SELECT admin_portal_is_staff(p_org) AND (
        p_rep = auth.uid()
        OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner')
        OR NOT EXISTS (SELECT 1 FROM mine)
        OR EXISTS (SELECT 1 FROM mine WHERE visibility_scope = 'all_data')
        OR EXISTS (SELECT 1 FROM team_members o JOIN mine ON mine.team_id = o.team_id
                   WHERE mine.visibility_scope = 'team_only'
                     AND o.user_id = p_rep AND o.removed_at IS NULL)
    )
$$;

CREATE OR REPLACE FUNCTION admin_portal_sees_all(p_org UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT admin_portal_can_see(p_org, '00000000-0000-0000-0000-000000000000')
$$;

DO $$
DECLARE
    t TEXT;
    fresh TEXT[] := ARRAY['workspace_settings', 'scorecards', 'scorecard_criteria',
        'knowledge_connectors', 'ai_roleplay_bots', 'practice_sessions', 'real_calls',
        'call_scores', 'drill_assignments', 'kota_threads', 'kota_messages',
        'kota_automations', 'precall_briefs'];
    reused TEXT[] := ARRAY['teams', 'team_members', 'audit_logs'];
    rule TEXT;
BEGIN
    FOREACH t IN ARRAY fresh || reused LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
    IF to_regprocedure('auth.uid()') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN; -- plain Postgres: RLS stays on with no client access
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION admin_portal_sync_training(UUID), admin_portal_sync_call(UUID),
            admin_portal_is_staff(UUID), admin_portal_can_see(UUID, UUID),
            admin_portal_sees_all(UUID) FROM anon;
    END IF;
    REVOKE ALL ON FUNCTION admin_portal_sync_training(UUID), admin_portal_sync_call(UUID)
        FROM authenticated;
    REVOKE ALL ON FUNCTION admin_portal_is_staff(UUID), admin_portal_can_see(UUID, UUID),
        admin_portal_sees_all(UUID) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION admin_portal_is_staff(UUID), admin_portal_can_see(UUID, UUID),
        admin_portal_sees_all(UUID) TO authenticated;

    FOREACH t IN ARRAY fresh || reused LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', t);
        END IF;
        EXECUTE format('REVOKE ALL ON %I FROM authenticated', t);
        IF t = 'audit_logs' THEN
            GRANT SELECT (id, org_id, actor_profile_id, target_profile_id, action, created_at)
                ON audit_logs TO authenticated;
        ELSIF t = 'real_calls' THEN
            -- Client names and summaries go through the API, which applies privacy rules.
            GRANT SELECT (id, org_id, rep_id, source, state, analyzed, occurred_at, updated_at)
                ON real_calls TO authenticated;
        ELSIF t = 'call_scores' THEN
            GRANT SELECT (id, org_id, rep_id, practice_session_id, real_call_id, overall,
                discovery, listening, value, objection_handling, closing, scored_at)
                ON call_scores TO authenticated;
        ELSIF t = 'team_members' THEN
            GRANT SELECT (id, org_id, team_id, user_id, role, visibility_scope, joined_team_at,
                removed_at) ON team_members TO authenticated;
        ELSE
            EXECUTE format('GRANT SELECT ON %I TO authenticated', t);
        END IF;

        rule := CASE
            WHEN t IN ('practice_sessions', 'real_calls', 'call_scores', 'drill_assignments')
                THEN 'admin_portal_can_see(org_id, rep_id)'
            WHEN t = 'team_members' THEN 'admin_portal_can_see(org_id, user_id)'
            WHEN t IN ('audit_logs', 'precall_briefs') THEN 'admin_portal_sees_all(org_id)'
            WHEN t = 'ai_roleplay_bots' THEN 'admin_portal_is_staff(org_id) AND '
                || '(privacy_mode = ''public'' OR created_by = (SELECT auth.uid()))'
            WHEN t = 'kota_threads' THEN 'admin_portal_is_staff(org_id) AND '
                || '(user_id = (SELECT auth.uid()) OR (is_shared AND admin_portal_sees_all(org_id)))'
            WHEN t = 'kota_messages' THEN 'EXISTS (SELECT 1 FROM kota_threads k '
                || 'WHERE k.id = thread_id)'
            WHEN t = 'kota_automations' THEN
                'admin_portal_is_staff(org_id) AND user_id = (SELECT auth.uid())'
            ELSE 'admin_portal_is_staff(org_id)'
        END;
        EXECUTE format('DROP POLICY IF EXISTS admin_portal_staff_read ON %I', t);
        EXECUTE format('CREATE POLICY admin_portal_staff_read ON %I FOR SELECT TO authenticated USING (%s)',
            t, rule);
    END LOOP;

    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND NOT puballtables) THEN
        FOREACH t IN ARRAY ARRAY['practice_sessions', 'real_calls', 'drill_assignments',
            'team_members', 'knowledge_connectors', 'audit_logs'] LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                           WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                             AND tablename = t) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
