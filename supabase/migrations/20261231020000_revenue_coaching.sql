-- Revenue coaching: deal intelligence, unified evaluations, review queue, live coaching,
-- and hiring assessments. Idempotent; safe to re-run.
-- Requires 20261230000000_admin_portal.sql and 20261231010000_integrations_mcp.sql
-- (deals.org_id, integrations, external_meetings, mcp_api_keys, crm_update_suggestions).

-- ---------------------------------------------------------------------------
-- 1. Deals. org_id, provider, external_id and contact_emails come from the integrations
--    migration; stage lives in pipeline_stages and extra CRM fields in custom_fields.
-- ---------------------------------------------------------------------------
ALTER TABLE deals
    ADD COLUMN IF NOT EXISTS forecast_category VARCHAR(16),
    ADD COLUMN IF NOT EXISTS next_step VARCHAR(500),
    ADD COLUMN IF NOT EXISTS coach_json JSONB,
    ADD COLUMN IF NOT EXISTS coach_fingerprint VARCHAR(64),
    ADD COLUMN IF NOT EXISTS coach_at TIMESTAMPTZ;
ALTER TABLE deals DROP CONSTRAINT IF EXISTS deals_forecast_chk;
ALTER TABLE deals ADD CONSTRAINT deals_forecast_chk CHECK (forecast_category IS NULL OR
    forecast_category IN ('pipeline', 'best_case', 'commit', 'closed', 'omitted'));
CREATE UNIQUE INDEX IF NOT EXISTS uq_deals_id_org ON deals (id, org_id);
CREATE INDEX IF NOT EXISTS idx_deals_org_created ON deals (org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deal_stakeholders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL,
    name VARCHAR(160) NOT NULL,
    title VARCHAR(160),
    email VARCHAR(255),
    role VARCHAR(20) NOT NULL DEFAULT 'unknown' CHECK (role IN
        ('champion', 'economic_buyer', 'decision_maker', 'influencer', 'blocker', 'user', 'unknown')),
    sentiment SMALLINT CHECK (sentiment BETWEEN -100 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (deal_id, org_id) REFERENCES deals (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_deal_stakeholders_org_created ON deal_stakeholders (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deal_stakeholders_deal ON deal_stakeholders (deal_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_deal_stakeholders_email
    ON deal_stakeholders (deal_id, lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS deal_touchpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL,
    kind VARCHAR(12) NOT NULL CHECK (kind IN ('call', 'email', 'meeting', 'note')),
    source VARCHAR(40) NOT NULL DEFAULT 'manual',
    direction VARCHAR(10) CHECK (direction IN ('inbound', 'outbound')),
    external_id VARCHAR(512),
    call_id UUID REFERENCES real_calls(id) ON DELETE CASCADE,
    subject VARCHAR(300) NOT NULL,
    body TEXT,
    sentiment SMALLINT CHECK (sentiment BETWEEN -100 AND 100),
    quotes JSONB NOT NULL DEFAULT '[]',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (deal_id, org_id) REFERENCES deals (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_deal_touchpoints_org_created ON deal_touchpoints (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deal_touchpoints_deal ON deal_touchpoints (deal_id, occurred_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_deal_touchpoints_call ON deal_touchpoints (deal_id, call_id)
    WHERE call_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_deal_touchpoints_ext
    ON deal_touchpoints (deal_id, source, external_id) WHERE external_id IS NOT NULL;

-- Child writes bump the deal so one Realtime subscription covers the whole deal.
CREATE OR REPLACE FUNCTION revenue_touch_deal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE deals SET updated_at = clock_timestamp()
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.deal_id ELSE NEW.deal_id END;
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_revenue_touch_deal ON deal_stakeholders;
CREATE TRIGGER trg_revenue_touch_deal AFTER INSERT OR UPDATE OR DELETE ON deal_stakeholders
    FOR EACH ROW EXECUTE FUNCTION revenue_touch_deal();
DROP TRIGGER IF EXISTS trg_revenue_touch_deal ON deal_touchpoints;
CREATE TRIGGER trg_revenue_touch_deal AFTER INSERT OR UPDATE OR DELETE ON deal_touchpoints
    FOR EACH ROW EXECUTE FUNCTION revenue_touch_deal();

-- real_calls.deal_id is the link; each linked call gets a touchpoint on that deal.
CREATE OR REPLACE FUNCTION revenue_link_call() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.deal_id IS NOT DISTINCT FROM NEW.deal_id THEN
        RETURN NULL;
    END IF;
    DELETE FROM deal_touchpoints WHERE call_id = NEW.id AND deal_id IS DISTINCT FROM NEW.deal_id;
    IF NEW.deal_id IS NOT NULL THEN
        INSERT INTO deal_touchpoints (org_id, deal_id, kind, source, call_id, subject, occurred_at)
        SELECT d.org_id, d.id, 'call', left(coalesce(NEW.provider, NEW.source), 40), NEW.id,
               'Call', NEW.occurred_at
        FROM deals d WHERE d.id = NEW.deal_id AND d.org_id = NEW.org_id
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_revenue_link_call ON real_calls;
CREATE TRIGGER trg_revenue_link_call AFTER INSERT OR UPDATE OF deal_id ON real_calls
    FOR EACH ROW EXECUTE FUNCTION revenue_link_call();
INSERT INTO deal_touchpoints (org_id, deal_id, kind, source, call_id, subject, occurred_at)
SELECT d.org_id, d.id, 'call', left(coalesce(r.provider, r.source), 40), r.id, 'Call', r.occurred_at
FROM real_calls r JOIN deals d ON d.id = r.deal_id AND d.org_id = r.org_id
ON CONFLICT DO NOTHING;

-- Kept apart from kota_threads so deal chats never surface in the workspace-wide Kota list.
CREATE TABLE IF NOT EXISTS deal_coach_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role VARCHAR(10) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]',
    model VARCHAR(80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY (deal_id, org_id) REFERENCES deals (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_deal_coach_messages_org_created
    ON deal_coach_messages (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deal_coach_messages_thread
    ON deal_coach_messages (deal_id, user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 2. Scorecards, evaluations, drills
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_scorecards_org_created ON scorecards (org_id, created_at DESC);
ALTER TABLE scorecard_criteria ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_scorecard_criteria_org_created
    ON scorecard_criteria (org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS call_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID UNIQUE REFERENCES unified_sessions(id) ON DELETE CASCADE,
    rooftop_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    overall_score INTEGER,
    flagged BOOLEAN NOT NULL DEFAULT false,
    flag_reason VARCHAR(255),
    reviewed_by_manager BOOLEAN NOT NULL DEFAULT false,
    reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- session_id stays set for captured calls, so the huddle's review state and the unified
-- evaluation share one row. evaluation_score is separate because the huddle rewrites
-- overall_score. Rows with source_type NULL are huddle-only.
ALTER TABLE call_evaluations ALTER COLUMN session_id DROP NOT NULL;
ALTER TABLE call_evaluations
    ADD COLUMN IF NOT EXISTS org_id UUID GENERATED ALWAYS AS (rooftop_id) STORED,
    ADD COLUMN IF NOT EXISTS rep_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(12),
    ADD COLUMN IF NOT EXISTS source_id UUID,
    ADD COLUMN IF NOT EXISTS scorecard_id UUID REFERENCES scorecards(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS scorecard_name VARCHAR(120),
    ADD COLUMN IF NOT EXISTS status VARCHAR(12),
    ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS error VARCHAR(300),
    ADD COLUMN IF NOT EXISTS evaluation_score SMALLINT,
    ADD COLUMN IF NOT EXISTS passed BOOLEAN,
    ADD COLUMN IF NOT EXISTS discovery SMALLINT,
    ADD COLUMN IF NOT EXISTS listening SMALLINT,
    ADD COLUMN IF NOT EXISTS value SMALLINT,
    ADD COLUMN IF NOT EXISTS objection_handling SMALLINT,
    ADD COLUMN IF NOT EXISTS closing SMALLINT,
    ADD COLUMN IF NOT EXISTS criteria_json JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS evidence_json JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS summary TEXT,
    ADD COLUMN IF NOT EXISTS model VARCHAR(80),
    ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS evaluated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS drills_checked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE call_evaluations DROP CONSTRAINT IF EXISTS call_evaluations_unified_chk;
ALTER TABLE call_evaluations ADD CONSTRAINT call_evaluations_unified_chk CHECK (
    (source_type IS NULL AND session_id IS NOT NULL) OR (
        source_type IS NOT NULL AND source_type IN ('practice', 'real_call', 'micro_drill')
        AND source_id IS NOT NULL AND rep_id IS NOT NULL
        AND status IS NOT NULL AND status IN ('pending', 'completed', 'failed')
        AND coalesce(evaluation_score, 0) BETWEEN 0 AND 100
        AND coalesce(discovery, 0) BETWEEN 0 AND 100
        AND coalesce(listening, 0) BETWEEN 0 AND 100
        AND coalesce(value, 0) BETWEEN 0 AND 100
        AND coalesce(objection_handling, 0) BETWEEN 0 AND 100
        AND coalesce(closing, 0) BETWEEN 0 AND 100));
CREATE UNIQUE INDEX IF NOT EXISTS uq_call_evaluations_source ON call_evaluations (org_id, source_id)
    WHERE source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_call_evaluations_org_created ON call_evaluations (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_evaluations_rep ON call_evaluations (org_id, rep_id, occurred_at DESC)
    WHERE status = 'completed';

ALTER TABLE drill_assignments
    ADD COLUMN IF NOT EXISTS evaluation_id UUID REFERENCES call_evaluations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS evidence_json JSONB,
    ADD COLUMN IF NOT EXISTS duration_minutes SMALLINT;
ALTER TABLE drill_assignments DROP CONSTRAINT IF EXISTS drill_assignments_minutes_chk;
ALTER TABLE drill_assignments ADD CONSTRAINT drill_assignments_minutes_chk
    CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 3 AND 5);
CREATE UNIQUE INDEX IF NOT EXISTS uq_drill_assignments_evaluation
    ON drill_assignments (evaluation_id, skill_id) WHERE evaluation_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Roleplay bots
-- ---------------------------------------------------------------------------
ALTER TABLE ai_roleplay_bots
    ADD COLUMN IF NOT EXISTS participants_json JSONB GENERATED ALWAYS AS
        (coalesce(persona_config -> 'stakeholders', '[]'::jsonb)) STORED,
    ADD COLUMN IF NOT EXISTS screen_aware BOOLEAN GENERATED ALWAYS AS
        (coalesce(trim(persona_config ->> 'screen_context'), '') <> '') STORED,
    ADD COLUMN IF NOT EXISTS grounding_refs TEXT[] GENERATED ALWAYS AS (grounding_doc_ids) STORED,
    -- Built from a real deal, so never offered for hiring assessments.
    ADD COLUMN IF NOT EXISTS from_deal BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_ai_roleplay_bots_org_created
    ON ai_roleplay_bots (org_id, created_at DESC);
-- Same rows as ai_roleplay_bots, so bots built here stay playable in the Training Hub.
CREATE OR REPLACE VIEW roleplay_bots AS
    SELECT id, org_id, created_by, name, description, call_type, difficulty, privacy_mode,
           language, persona_config, participants_json, screen_aware, grounding_refs,
           pack_name, parent_bot_id, scenario_id, created_at, updated_at, archived_at,
           from_deal
    FROM ai_roleplay_bots;
DO $$
BEGIN
    IF current_setting('server_version_num')::int >= 150000 THEN
        ALTER VIEW roleplay_bots SET (security_invoker = true);
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Review queue and approved collateral
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS review_queue_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL,
    rep_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    kind VARCHAR(12) NOT NULL CHECK (kind IN ('email', 'crm_field', 'forecast')),
    title VARCHAR(200) NOT NULL,
    proposed_payload JSONB NOT NULL,
    evidence_json JSONB NOT NULL DEFAULT '[]',
    status VARCHAR(10) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    source VARCHAR(20) NOT NULL DEFAULT 'kota',
    -- Set when the CRM auto-fill pipeline owns delivery of this item.
    crm_suggestion_id UUID UNIQUE REFERENCES crm_update_suggestions(id) ON DELETE CASCADE,
    dedupe_key VARCHAR(200),
    -- Set while an approval is being delivered, so two reviewers can't apply it twice.
    claimed_at TIMESTAMPTZ,
    delivery_status VARCHAR(16) CHECK (delivery_status IN
        ('applied', 'synced', 'sent', 'manual', 'failed')),
    delivery_error VARCHAR(300),
    decided_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (deal_id, org_id) REFERENCES deals (id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_review_queue_org_created ON review_queue_items (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_review_queue_deal ON review_queue_items (deal_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_review_queue_pending ON review_queue_items (deal_id, dedupe_key)
    WHERE status = 'pending' AND dedupe_key IS NOT NULL;

-- CRM auto-fill suggestions appear in the same queue. crm_update_suggestions stays the
-- owner of their status and write-back.
CREATE OR REPLACE FUNCTION revenue_mirror_suggestion() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    f JSONB := admin_portal_arr(NEW.fields);
    names TEXT;
BEGIN
    SELECT string_agg(replace(x->>'field', '_', ' '), ', ') INTO names FROM jsonb_array_elements(f) x;
    INSERT INTO review_queue_items AS r (org_id, deal_id, rep_id, kind, title, proposed_payload,
        evidence_json, status, source, crm_suggestion_id, claimed_at, delivery_status,
        delivery_error, decided_by, decided_at, created_at)
    VALUES (NEW.org_id, NEW.deal_id, NEW.rep_id, 'crm_field',
        left('Update ' || coalesce(names, 'CRM fields'), 200),
        jsonb_build_object('fields', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'field', x->>'field', 'value', x->'value')), '[]') FROM jsonb_array_elements(f) x)),
        (SELECT coalesce(jsonb_agg(jsonb_build_object('quote', x->>'evidence',
            'call_id', NEW.real_call_id, 'label', 'Call')), '[]')
         FROM jsonb_array_elements(f) x WHERE coalesce(x->>'evidence', '') <> ''),
        CASE NEW.status WHEN 'applied' THEN 'approved' WHEN 'rejected' THEN 'rejected'
            ELSE 'pending' END,
        'crm_autofill', NEW.id,
        CASE WHEN NEW.status = 'applying' THEN now() END,
        CASE NEW.status WHEN 'applied' THEN 'synced' WHEN 'failed' THEN 'failed' END,
        left(NEW.error_message, 300), NEW.reviewed_by, NEW.reviewed_at, NEW.created_at)
    ON CONFLICT (crm_suggestion_id) DO UPDATE SET title = EXCLUDED.title,
        proposed_payload = EXCLUDED.proposed_payload, evidence_json = EXCLUDED.evidence_json,
        status = EXCLUDED.status, claimed_at = EXCLUDED.claimed_at,
        delivery_status = EXCLUDED.delivery_status, delivery_error = EXCLUDED.delivery_error,
        decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at,
        updated_at = clock_timestamp();
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_revenue_mirror_suggestion ON crm_update_suggestions;
CREATE TRIGGER trg_revenue_mirror_suggestion AFTER INSERT OR UPDATE ON crm_update_suggestions
    FOR EACH ROW EXECUTE FUNCTION revenue_mirror_suggestion();
UPDATE crm_update_suggestions SET status = status
WHERE NOT EXISTS (SELECT 1 FROM review_queue_items r WHERE r.crm_suggestion_id = crm_update_suggestions.id);

-- Customer-facing material admins have cleared for reps to send.
CREATE TABLE IF NOT EXISTS approved_collateral (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    description VARCHAR(600) NOT NULL,
    url VARCHAR(2000) NOT NULL CHECK (url LIKE 'https://%'),
    approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approved_collateral_org_created
    ON approved_collateral (org_id, created_at DESC);

-- Live coaching sessions. Only a hash of the short-lived session token is stored, and
-- in-call transcript text is never persisted.
CREATE TABLE IF NOT EXISTS whisper_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    deal_id UUID REFERENCES deals(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    prompt_count INTEGER NOT NULL DEFAULT 0,
    last_prompt_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_whisper_sessions_org_created ON whisper_sessions (org_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. Indexes on the integrations tables
-- ---------------------------------------------------------------------------
ALTER TABLE integration_webhook_events ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ
    GENERATED ALWAYS AS (received_at) STORED;
CREATE INDEX IF NOT EXISTS idx_integrations_org_created ON integrations (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_events_org_created
    ON integration_webhook_events (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_external_meetings_org_created
    ON external_meetings (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_org_created ON mcp_api_keys (org_id, created_at DESC);

-- One-time OAuth state for connecting a provider.
CREATE TABLE IF NOT EXISTS integration_oauth_states (
    state_hash CHAR(64) PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    sealed TEXT NOT NULL,
    return_to VARCHAR(200) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_integration_oauth_states_org_created
    ON integration_oauth_states (org_id, created_at DESC);

-- Documents synced through a member's own OAuth grant. Stored apart from the shared
-- knowledge base so only readers allowed by `sharing` and the provider ACL reach them.
CREATE TABLE IF NOT EXISTS integration_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    external_id VARCHAR(400) NOT NULL,
    title VARCHAR(300) NOT NULL,
    url TEXT,
    body TEXT NOT NULL,
    version TEXT,
    sharing VARCHAR(10) NOT NULL DEFAULT 'private'
        CHECK (sharing IN ('private', 'source', 'team', 'workspace')),
    acl_emails TEXT[] NOT NULL DEFAULT '{}',
    acl_domains TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (integration_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_integration_documents_org_created
    ON integration_documents (org_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 6. Hiring assessments. Everything a candidate sees is copied in at creation; results
--    stay here and never reach training_sessions, call_evaluations, or leaderboards.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hiring_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    company_name VARCHAR(200) NOT NULL,
    candidate_name VARCHAR(160) NOT NULL,
    candidate_email VARCHAR(255),
    scenario_json JSONB NOT NULL,
    rubric_json JSONB NOT NULL,
    max_turns SMALLINT NOT NULL DEFAULT 12 CHECK (max_turns BETWEEN 3 AND 30),
    transcript_json JSONB NOT NULL DEFAULT '[]',
    status VARCHAR(12) NOT NULL DEFAULT 'invited' CHECK (status IN
        ('invited', 'in_progress', 'scoring', 'completed', 'revoked')),
    busy_until TIMESTAMPTZ,
    result_json JSONB,
    expires_at TIMESTAMPTZ NOT NULL,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hiring_assessments_org_created
    ON hiring_assessments (org_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. RLS: members read their own rows, staff read what their visibility allows.
--    Only the API writes. Grants cover the columns Realtime needs; content goes via the API.
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION revenue_touch_deal(), revenue_link_call(), revenue_mirror_suggestion()
    FROM PUBLIC;
REVOKE ALL ON roleplay_bots FROM PUBLIC;

DO $$
DECLARE
    t TEXT;
    rule TEXT;
    cols TEXT;
    all_tables TEXT[] := ARRAY['deals', 'deal_stakeholders', 'deal_touchpoints',
        'deal_coach_messages', 'call_evaluations', 'review_queue_items', 'approved_collateral',
        'whisper_sessions', 'hiring_assessments', 'integration_oauth_states',
        'integration_documents'];
BEGIN
    FOREACH t IN ARRAY all_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
    IF to_regprocedure('auth.uid()') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN; -- plain Postgres: RLS stays on with no client access
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION revenue_touch_deal(), revenue_link_call(),
            revenue_mirror_suggestion() FROM anon;
        REVOKE ALL ON roleplay_bots FROM anon;
    END IF;
    REVOKE ALL ON FUNCTION revenue_touch_deal(), revenue_link_call(),
        revenue_mirror_suggestion() FROM authenticated;
    REVOKE ALL ON roleplay_bots FROM authenticated;
    IF current_setting('server_version_num')::int >= 150000 THEN
        GRANT SELECT ON roleplay_bots TO authenticated;
    END IF;

    FOREACH t IN ARRAY all_tables LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', t);
        END IF;
        EXECUTE format('REVOKE ALL ON %I FROM authenticated', t);
        EXECUTE format('DROP POLICY IF EXISTS revenue_read ON %I', t);
        cols := NULL;
        CASE t
            WHEN 'deals' THEN
                cols := 'id, org_id, owner_id, status, created_at, updated_at, deleted_at';
                rule := 'org_id IS NOT NULL AND integrations_can_see(org_id, '
                    || 'coalesce(owner_id, ''00000000-0000-0000-0000-000000000000''))';
            WHEN 'deal_stakeholders', 'deal_touchpoints' THEN
                cols := 'id, org_id, deal_id, created_at';
                rule := 'EXISTS (SELECT 1 FROM deals d WHERE d.id = deal_id)';
            WHEN 'deal_coach_messages' THEN
                cols := 'id, org_id, deal_id, user_id, role, created_at';
                rule := 'user_id = (SELECT auth.uid()) AND '
                    || 'EXISTS (SELECT 1 FROM deals d WHERE d.id = deal_id)';
            WHEN 'call_evaluations' THEN
                cols := 'id, org_id, rep_id, source_type, source_id, status, evaluation_score, '
                    || 'passed, discovery, listening, value, objection_handling, closing, '
                    || 'occurred_at, evaluated_at, created_at, updated_at';
                rule := 'rep_id IS NOT NULL AND integrations_can_see(org_id, rep_id)';
            WHEN 'review_queue_items' THEN
                cols := 'id, org_id, deal_id, rep_id, kind, status, delivery_status, created_at, updated_at';
                rule := 'EXISTS (SELECT 1 FROM deals d WHERE d.id = deal_id)';
            WHEN 'approved_collateral' THEN
                cols := 'id, org_id, title, description, url, archived_at, created_at';
                rule := 'archived_at IS NULL AND integrations_is_member(org_id)';
            WHEN 'hiring_assessments' THEN
                cols := 'id, org_id, status, expires_at, completed_at, created_at';
                rule := 'admin_portal_sees_all(org_id)';
            ELSE NULL; -- tokens and connector documents: no client access
        END CASE;
        IF cols IS NOT NULL THEN
            EXECUTE format('GRANT SELECT (%s) ON %I TO authenticated', cols, t);
            EXECUTE format('CREATE POLICY revenue_read ON %I FOR SELECT TO authenticated USING (%s)', t, rule);
        END IF;
    END LOOP;

    -- Reps get live updates for their own drills and may read scorecards and visible bots.
    DROP POLICY IF EXISTS revenue_read ON drill_assignments;
    CREATE POLICY revenue_read ON drill_assignments FOR SELECT TO authenticated
        USING (rep_id = (SELECT auth.uid()) AND integrations_is_member(org_id));
    FOREACH t IN ARRAY ARRAY['scorecards', 'scorecard_criteria'] LOOP
        EXECUTE format('DROP POLICY IF EXISTS revenue_read ON %I', t);
        EXECUTE format('CREATE POLICY revenue_read ON %I FOR SELECT TO authenticated '
            'USING (integrations_is_member(org_id))', t);
    END LOOP;
    DROP POLICY IF EXISTS revenue_read ON ai_roleplay_bots;
    CREATE POLICY revenue_read ON ai_roleplay_bots FOR SELECT TO authenticated
        USING (archived_at IS NULL AND integrations_is_member(org_id)
               AND (privacy_mode = 'public' OR created_by = (SELECT auth.uid())));

    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND NOT puballtables) THEN
        FOREACH t IN ARRAY ARRAY['call_evaluations', 'review_queue_items', 'deals',
            'integrations', 'external_meetings', 'audit_logs'] LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                           WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                             AND tablename = t) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
