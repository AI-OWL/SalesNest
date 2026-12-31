-- Integrations ecosystem and remote MCP server. Idempotent; safe to re-run.
-- Requires 20261230000000_admin_portal.sql (scorecards, bots, calls, drills, RLS helpers).
--
-- Reused tables: audit_logs, deals/contacts/pipelines, ai_roleplay_bots, real_calls,
-- call_scores, drill_assignments, workspace_oauth_states,
-- onboarding_rag_documents/chunks.

-- ---------------------------------------------------------------------------
-- 1. Existing tables
-- ---------------------------------------------------------------------------
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor TEXT;    -- email or MCP:<client>
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS resource TEXT;
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_action ON audit_logs (org_id, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON audit_logs (actor_profile_id, created_at DESC);

ALTER TABLE ai_roleplay_bots ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE ai_roleplay_bots ADD COLUMN IF NOT EXISTS scorecard_id UUID
    REFERENCES scorecards(id) ON DELETE SET NULL;

-- deals, contacts and pipelines predate the migrations in this repo. Create them where absent.
CREATE TABLE IF NOT EXISTS pipelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Sales Pipeline',
    description TEXT,
    currency TEXT DEFAULT 'USD',
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pipeline_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    probability INTEGER DEFAULT 0,
    color TEXT DEFAULT '#3B82F6',
    is_won BOOLEAN DEFAULT false,
    is_lost BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    first_name TEXT, last_name TEXT, full_name TEXT, email TEXT, phone TEXT,
    company TEXT, job_title TEXT, lead_source TEXT,
    custom_fields JSONB DEFAULT '{}',
    owner_id UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    pipeline_id UUID NOT NULL REFERENCES pipelines(id),
    stage_id UUID NOT NULL REFERENCES pipeline_stages(id),
    title TEXT NOT NULL,
    value NUMERIC DEFAULT 0,
    currency TEXT DEFAULT 'USD',
    close_date DATE,
    probability INTEGER DEFAULT 0,
    contact_id UUID REFERENCES contacts(id),
    company_name TEXT,
    status TEXT DEFAULT 'open',
    ai_next_action TEXT,
    ai_risk_level TEXT,
    custom_fields JSONB DEFAULT '{}',
    notes TEXT,
    owner_id UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

ALTER TABLE pipelines ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE pipelines ADD COLUMN IF NOT EXISTS provider VARCHAR(32);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pipelines_org_provider ON pipelines (org_id, provider)
    WHERE provider IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pipeline_stages_name ON pipeline_stages (pipeline_id, name);

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS provider VARCHAR(32);
CREATE UNIQUE INDEX IF NOT EXISTS uq_contacts_org_email ON contacts (org_id, provider, email)
    WHERE provider IS NOT NULL;

ALTER TABLE deals ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS provider VARCHAR(32);
ALTER TABLE deals ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS contact_emails TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE deals ADD COLUMN IF NOT EXISTS external_updated_at TIMESTAMPTZ;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS next_step VARCHAR(500);
CREATE UNIQUE INDEX IF NOT EXISTS uq_deals_org_external ON deals (org_id, provider, external_id)
    WHERE external_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deals_org_owner ON deals (org_id, owner_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_deals_contact_emails ON deals USING gin (contact_emails);

ALTER TABLE real_calls ADD COLUMN IF NOT EXISTS deal_id UUID REFERENCES deals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_real_calls_deal ON real_calls (deal_id) WHERE deal_id IS NOT NULL;

ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS scorecard_id UUID REFERENCES scorecards(id) ON DELETE SET NULL;
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS talk_ratio NUMERIC(4, 3)
    CHECK (talk_ratio BETWEEN 0 AND 1); -- share of words spoken by the rep
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS evidence JSONB NOT NULL DEFAULT '[]';
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS criteria_scores JSONB NOT NULL DEFAULT '[]';
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS competitors TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS qa_scored_at TIMESTAMPTZ;
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS search_embedding REAL[];
ALTER TABLE call_scores ADD COLUMN IF NOT EXISTS search_embedded_at TIMESTAMPTZ;

ALTER TABLE drill_assignments ADD COLUMN IF NOT EXISTS duration_minutes SMALLINT;
ALTER TABLE drill_assignments DROP CONSTRAINT IF EXISTS drill_assignments_minutes_chk;
ALTER TABLE drill_assignments ADD CONSTRAINT drill_assignments_minutes_chk
    CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 3 AND 5);
-- One micro-drill per weak skill on a call. The older one-per-call index is replaced.
CREATE UNIQUE INDEX IF NOT EXISTS uq_drill_assignments_trigger_skill
    ON drill_assignments (source_call_id, skill_id) WHERE source_type = 'micro_drill';
DROP INDEX IF EXISTS uq_drill_assignments_trigger;

-- ---------------------------------------------------------------------------
-- 2. Integrations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL CHECK (provider IN ('salesforce', 'hubspot', 'dynamics',
        'google_calendar', 'outlook_calendar', 'google_meet', 'zoom', 'ms_teams', 'gong',
        'chorus', 'aircall', 'dialpad', 'slack', 'google_drive', 'notion', 'workday_learning',
        'webhook_custom')),
    auth_scope VARCHAR(16) NOT NULL CHECK (auth_scope IN ('workspace', 'personal_oauth')),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    connected_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'connected'
        CHECK (status IN ('connected', 'disconnected', 'error', 'syncing')),
    encrypted_credentials TEXT,
    encrypted_webhook_secret TEXT,
    external_account_id TEXT, -- routes app-level webhooks (Slack team, Zoom account, HubSpot portal)
    config_json JSONB NOT NULL DEFAULT '{}',
    last_synced_at TIMESTAMPTZ,
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((auth_scope = 'personal_oauth') = (user_id IS NOT NULL)),
    CHECK (status <> 'disconnected'
        OR (encrypted_credentials IS NULL AND encrypted_webhook_secret IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_integrations_workspace ON integrations (org_id, provider)
    WHERE auth_scope = 'workspace';
CREATE UNIQUE INDEX IF NOT EXISTS uq_integrations_personal ON integrations (org_id, provider, user_id)
    WHERE auth_scope = 'personal_oauth';
CREATE INDEX IF NOT EXISTS idx_integrations_account ON integrations (provider, external_account_id)
    WHERE external_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_integrations_due ON integrations (last_synced_at NULLS FIRST)
    WHERE status IN ('connected', 'error');
CREATE INDEX IF NOT EXISTS idx_integrations_user ON integrations (user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS integration_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    integration_id UUID REFERENCES integrations(id) ON DELETE SET NULL,
    provider VARCHAR(32) NOT NULL,
    external_event_id VARCHAR(300) NOT NULL,
    event_type VARCHAR(120) NOT NULL,
    payload_json JSONB NOT NULL DEFAULT '{}',
    status VARCHAR(12) NOT NULL DEFAULT 'received'
        CHECK (status IN ('received', 'processing', 'processed', 'failed')),
    error_message VARCHAR(500),
    attempts SMALLINT NOT NULL DEFAULT 0,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    claimed_at TIMESTAMPTZ,
    processed_at TIMESTAMPTZ,
    -- Scoped to the org so one tenant's event ids can't suppress another's.
    UNIQUE (org_id, provider, external_event_id)
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_org ON integration_webhook_events (org_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_events_integration
    ON integration_webhook_events (integration_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_events_open ON integration_webhook_events (received_at)
    WHERE status IN ('received', 'processing');

CREATE TABLE IF NOT EXISTS external_meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    integration_id UUID REFERENCES integrations(id) ON DELETE CASCADE,
    external_event_id TEXT NOT NULL,
    title VARCHAR(500) NOT NULL,
    meeting_url TEXT,
    platform VARCHAR(16) CHECK (platform IN ('google_meet', 'zoom', 'ms_teams')),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    attendees_json JSONB NOT NULL DEFAULT '[]',
    matched_deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
    -- Kept here because precall_briefs is the shared admin feed; this one is the rep's own.
    brief_json JSONB,
    brief_model VARCHAR(80),
    brief_sent_at TIMESTAMPTZ,
    brief_claimed_at TIMESTAMPTZ,
    recording_status VARCHAR(12) NOT NULL DEFAULT 'scheduled'
        CHECK (recording_status IN ('scheduled', 'recording', 'completed', 'skipped')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (org_id, rep_id, external_event_id)
);
CREATE INDEX IF NOT EXISTS idx_external_meetings_org_start ON external_meetings (org_id, start_time);
CREATE INDEX IF NOT EXISTS idx_external_meetings_rep_start ON external_meetings (rep_id, start_time);
CREATE INDEX IF NOT EXISTS idx_external_meetings_brief_due ON external_meetings (start_time)
    WHERE matched_deal_id IS NOT NULL AND brief_sent_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_external_meetings_deal ON external_meetings (matched_deal_id);

CREATE TABLE IF NOT EXISTS crm_update_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    real_call_id UUID REFERENCES real_calls(id) ON DELETE SET NULL,
    -- [{field, crm_field, value, evidence}]
    fields JSONB NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'applying', 'applied', 'rejected', 'failed')),
    error_message VARCHAR(500),
    reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    applied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (real_call_id, deal_id)
);
CREATE INDEX IF NOT EXISTS idx_crm_suggestions_org ON crm_update_suggestions (org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_suggestions_rep ON crm_update_suggestions (rep_id, status);

-- ---------------------------------------------------------------------------
-- 3. MCP credentials. Only SHA-256 hashes of keys and tokens are stored.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mcp_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    key_prefix VARCHAR(16) NOT NULL,
    key_hash CHAR(64) NOT NULL UNIQUE,
    scopes VARCHAR(12) NOT NULL DEFAULT 'read_only' CHECK (scopes IN ('read_only', 'read_write')),
    role_scope VARCHAR(10) NOT NULL CHECK (role_scope IN ('owner', 'admin', 'manager', 'rep')),
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_org_user ON mcp_api_keys (org_id, user_id);

-- A dynamically registered client has no owner until someone consents. Each consent is one
-- grant row; `client_id` is shared when the same registration is authorized again.
CREATE TABLE IF NOT EXISTS mcp_oauth_clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(64) NOT NULL,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    client_metadata JSONB NOT NULL,
    encrypted_client_secret TEXT,
    key_hash CHAR(64) UNIQUE,          -- access token
    refresh_hash CHAR(64) UNIQUE,
    code_hash CHAR(64) UNIQUE,         -- one-time authorization code
    grant_json JSONB NOT NULL DEFAULT '{}',
    expires_at TIMESTAMPTZ,
    refresh_expires_at TIMESTAMPTZ,
    scopes VARCHAR(12) NOT NULL DEFAULT 'read_only' CHECK (scopes IN ('read_only', 'read_write')),
    role_scope VARCHAR(10) CHECK (role_scope IN ('owner', 'admin', 'manager', 'rep')),
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((org_id IS NULL) = (user_id IS NULL) AND (user_id IS NULL) = (role_scope IS NULL)),
    CHECK (user_id IS NOT NULL OR (key_hash IS NULL AND code_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_clients_client ON mcp_oauth_clients (client_id);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_clients_org_user ON mcp_oauth_clients (org_id, user_id);

-- ---------------------------------------------------------------------------
-- 4. RLS: members read their own rows, staff read what they may see. Only the API writes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION integrations_is_member(p_org UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT p_org <> 'a0000000-0000-0000-0000-000000000001'::uuid AND (
        EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.organization_id = p_org)
        OR admin_portal_is_staff(p_org))
$$;

CREATE OR REPLACE FUNCTION integrations_can_see(p_org UUID, p_user UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT (p_user = auth.uid() AND integrations_is_member(p_org))
        OR admin_portal_can_see(p_org, p_user)
$$;

CREATE INDEX IF NOT EXISTS idx_rag_documents_acl ON onboarding_rag_documents (organization_id)
    WHERE session_id LIKE 'acl:%';

DO $$
DECLARE
    t TEXT;
    fresh TEXT[] := ARRAY['integrations', 'integration_webhook_events', 'external_meetings',
        'crm_update_suggestions', 'mcp_api_keys', 'mcp_oauth_clients'];
    grants JSONB := '{
        "integrations": "id, org_id, provider, auth_scope, user_id, status, last_synced_at, error_message, created_at, updated_at",
        "integration_webhook_events": "id, org_id, integration_id, provider, event_type, status, error_message, received_at, processed_at",
        "external_meetings": "id, org_id, rep_id, start_time, end_time, platform, brief_sent_at, recording_status, updated_at",
        "crm_update_suggestions": "id, org_id, rep_id, status, updated_at",
        "mcp_api_keys": "id, org_id, user_id, name, key_prefix, scopes, role_scope, last_used_at, revoked_at, created_at",
        "mcp_oauth_clients": "id, org_id, user_id, name, scopes, role_scope, last_used_at, revoked_at, created_at"
    }';
    rule TEXT;
BEGIN
    FOREACH t IN ARRAY fresh || ARRAY['deals', 'contacts', 'pipelines', 'pipeline_stages'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
    REVOKE ALL ON FUNCTION integrations_is_member(UUID), integrations_can_see(UUID, UUID) FROM PUBLIC;
    IF to_regprocedure('auth.uid()') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN; -- plain Postgres: RLS stays on with no client access
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION integrations_is_member(UUID), integrations_can_see(UUID, UUID) FROM anon;
    END IF;
    GRANT EXECUTE ON FUNCTION integrations_is_member(UUID), integrations_can_see(UUID, UUID)
        TO authenticated;

    FOREACH t IN ARRAY fresh LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', t);
        END IF;
        EXECUTE format('REVOKE ALL ON %I FROM authenticated', t);
        EXECUTE format('GRANT SELECT (%s) ON %I TO authenticated', grants->>t, t);
        rule := CASE t
            WHEN 'integrations' THEN '(auth_scope = ''workspace'' AND integrations_is_member(org_id)) '
                || 'OR (user_id = (SELECT auth.uid()) AND integrations_is_member(org_id))'
            WHEN 'integration_webhook_events' THEN 'admin_portal_sees_all(org_id) OR EXISTS ('
                || 'SELECT 1 FROM integrations i WHERE i.id = integration_id '
                || 'AND i.user_id = (SELECT auth.uid()))'
            WHEN 'external_meetings' THEN 'integrations_can_see(org_id, rep_id)'
            WHEN 'crm_update_suggestions' THEN 'integrations_can_see(org_id, rep_id)'
            ELSE 'user_id = (SELECT auth.uid()) AND integrations_is_member(org_id)'
        END;
        EXECUTE format('DROP POLICY IF EXISTS integrations_read ON %I', t);
        EXECUTE format('CREATE POLICY integrations_read ON %I FOR SELECT TO authenticated USING (%s)',
            t, rule);
    END LOOP;

    -- Members see their own audit entries; staff keep the org-wide policy.
    DROP POLICY IF EXISTS integrations_own_audit ON audit_logs;
    CREATE POLICY integrations_own_audit ON audit_logs FOR SELECT TO authenticated
        USING (actor_profile_id = (SELECT auth.uid()) AND integrations_is_member(org_id));

    -- ACL-scoped documents are only readable through the API, which checks the ACL.
    FOREACH t IN ARRAY ARRAY['onboarding_rag_documents', 'onboarding_rag_chunks', 'onboarding_rag_jobs'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS integrations_hide_acl_docs ON %I', t);
        EXECUTE format('CREATE POLICY integrations_hide_acl_docs ON %I AS RESTRICTIVE FOR ALL '
            || 'TO authenticated USING (session_id NOT LIKE ''acl:%%'')', t);
    END LOOP;

    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND NOT puballtables) THEN
        FOREACH t IN ARRAY ARRAY['integrations', 'external_meetings', 'integration_webhook_events',
            'audit_logs', 'crm_update_suggestions'] LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                           WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                             AND tablename = t) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
