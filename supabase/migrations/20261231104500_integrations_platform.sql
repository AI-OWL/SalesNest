-- Align the live integrations platform (org_id tables) with the catalog + health columns.
-- Reuses existing integrations, integration_webhook_events, mcp_api_keys, audit_logs.
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS integration_catalog (
    provider VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(64) NOT NULL,
    auth_scope VARCHAR(32) NOT NULL,
    auth_type VARCHAR(32) NOT NULL,
    engine VARCHAR(32) NOT NULL DEFAULT 'none',
    engine_provider VARCHAR(64),
    capabilities TEXT[] NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_catalog_category
    ON integration_catalog (category, sort_order);

ALTER TABLE integrations ADD COLUMN IF NOT EXISTS last_health_check_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_integrations_org_provider
    ON integrations (org_id, provider);

-- Allow the full catalog on the existing connections table (legacy ids kept).
ALTER TABLE integrations DROP CONSTRAINT IF EXISTS integrations_provider_check;
ALTER TABLE integrations ADD CONSTRAINT integrations_provider_check CHECK (
    provider IN (
        'salesforce','hubspot','dynamics','microsoft_dynamics','pipedrive','zoho_crm','followupboss','vinsolutions',
        'gong','chorus','clari_copilot','modjo','otter','fathom','fireflies','zoom','zoom_phone','zoom_meetings',
        'ringcentral','salesloft','outreach','orum','salesfinity','aircall','dialpad','kixie','openphone','crono',
        'google_calendar','outlook_calendar','google_meet','ms_teams','microsoft_teams','microsoft_teams_meetings',
        'slack','google_chat','gmail','outlook_mail','google_drive','notion','confluence','seismic','highspot','sharepoint',
        'workday_learning','mindtickle','workramp','lessonly','scorm_export',
        'okta_sso','google_workspace_sso','webhook_custom','custom_webhooks','data_export_api','salesnest_mcp'
    )
);

-- Live DBs may already have a hashed-state table with a different shape.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'integration_oauth_states'
      AND column_name = 'state_hash'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'integration_oauth_states_legacy'
  ) THEN
    ALTER TABLE integration_oauth_states RENAME TO integration_oauth_states_legacy;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS integration_oauth_states (
    state_token VARCHAR(128) PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider VARCHAR(64) NOT NULL,
    redirect_uri TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO integration_catalog (provider, name, description, category, auth_scope, auth_type, engine, engine_provider, capabilities, sort_order)
VALUES
    ('salesforce', 'Salesforce', 'Sync deals, contacts, and CRM auto-fill', 'crm', 'workspace', 'oauth2', 'crm', 'salesforce', ARRAY['deals','contacts','pipeline'], 10),
    ('hubspot', 'HubSpot', 'Sync deals, contacts, and CRM auto-fill', 'crm', 'workspace', 'oauth2', 'crm', 'hubspot', ARRAY['deals','contacts','pipeline'], 20),
    ('microsoft_dynamics', 'Microsoft Dynamics 365', 'Sync accounts, opportunities, and activities', 'crm', 'workspace', 'oauth2', 'none', NULL, ARRAY['deals','accounts'], 30),
    ('pipedrive', 'Pipedrive', 'Sync deals, stages, and lost reasons', 'crm', 'workspace', 'oauth2', 'none', NULL, ARRAY['deals','pipeline'], 40),
    ('zoho_crm', 'Zoho CRM', 'Multi-module CRM sync for global teams', 'crm', 'workspace', 'oauth2', 'none', NULL, ARRAY['deals','contacts'], 50),
    ('followupboss', 'Follow Up Boss', 'Ingest people and activity from Follow Up Boss', 'crm', 'workspace', 'api_key', 'crm', 'followupboss', ARRAY['contacts','activity'], 60),
    ('vinsolutions', 'VinSolutions', 'Automotive CRM leads, deals, and showroom activity', 'crm', 'workspace', 'api_key', 'none', NULL, ARRAY['leads','deals'], 70),
    ('gong', 'Gong', 'Import recorded calls and conversation intelligence', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','transcripts'], 110),
    ('chorus', 'Chorus', 'Import call recordings and deal insights', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','transcripts'], 120),
    ('clari_copilot', 'Clari Copilot', 'Live call coaching and post-call summaries', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','coaching'], 130),
    ('modjo', 'Modjo', 'Call recording and coaching insights', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls'], 140),
    ('otter', 'Otter.ai', 'Meeting transcripts and notes', 'call_recorders', 'personal', 'oauth2', 'none', NULL, ARRAY['transcripts','meetings'], 150),
    ('fathom', 'Fathom', 'AI meeting notes and highlights', 'call_recorders', 'personal', 'oauth2', 'none', NULL, ARRAY['meetings','notes'], 160),
    ('fireflies', 'Fireflies.ai', 'Meeting transcripts and action items', 'call_recorders', 'personal', 'oauth2', 'none', NULL, ARRAY['transcripts','meetings'], 170),
    ('zoom_phone', 'Zoom Phone', 'Call recordings and PSTN activity', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls'], 180),
    ('ringcentral', 'RingCentral', 'Cloud phone calls and recordings', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls'], 190),
    ('salesloft', 'Salesloft', 'Cadence activity and call outcomes', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','sequences'], 200),
    ('outreach', 'Outreach', 'Sequences, replies, and outbound coaching', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['sequences','calls'], 210),
    ('orum', 'Orum', 'Parallel dialer activity and connect rates', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','dialer'], 220),
    ('salesfinity', 'Salesfinity', 'Dialer sessions and conversation outcomes', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','dialer'], 230),
    ('aircall', 'Aircall', 'Cloud phone recordings and call logs', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls'], 240),
    ('dialpad', 'Dialpad', 'Voice, meetings, and AI recaps', 'call_recorders', 'workspace', 'oauth2', 'none', NULL, ARRAY['calls','meetings'], 250),
    ('kixie', 'Kixie', 'Power dialer calls and dispositions', 'call_recorders', 'workspace', 'api_key', 'none', NULL, ARRAY['calls','dialer'], 260),
    ('openphone', 'OpenPhone', 'Business phone calls and texts', 'call_recorders', 'workspace', 'api_key', 'none', NULL, ARRAY['calls','sms'], 270),
    ('crono', 'Crono', 'Dialer activity for outbound teams', 'call_recorders', 'workspace', 'api_key', 'none', NULL, ARRAY['calls','dialer'], 280),
    ('google_calendar', 'Google Calendar', 'Sync meetings and calendar events for rep activity', 'calendars', 'personal', 'oauth2', 'workspace', 'google_calendar', ARRAY['meetings','calendar'], 310),
    ('outlook_calendar', 'Outlook Calendar', 'Sync Outlook meetings for briefs and availability', 'calendars', 'personal', 'oauth2', 'workspace', 'outlook', ARRAY['meetings','calendar'], 320),
    ('google_meet', 'Google Meet', 'Meeting attendance and conference context', 'calendars', 'personal', 'oauth2', 'workspace', 'google_calendar', ARRAY['meetings'], 330),
    ('zoom_meetings', 'Zoom Meetings', 'Scheduled meetings and recordings', 'calendars', 'workspace', 'oauth2', 'none', NULL, ARRAY['meetings'], 340),
    ('microsoft_teams_meetings', 'Microsoft Teams Meetings', 'Teams meetings for briefs and coaching', 'calendars', 'workspace', 'oauth2', 'workspace', 'microsoft_teams', ARRAY['meetings'], 350),
    ('slack', 'Slack', 'Watch channels for deal updates and team knowledge', 'messaging', 'workspace', 'oauth2', 'workspace', 'slack', ARRAY['messages','channels'], 410),
    ('microsoft_teams', 'Microsoft Teams', 'Sync Teams chats and channels for coaching context', 'messaging', 'workspace', 'oauth2', 'workspace', 'microsoft_teams', ARRAY['messages','channels'], 420),
    ('google_chat', 'Google Chat', 'Ingest chat spaces and messages for team knowledge', 'messaging', 'workspace', 'oauth2', 'workspace', 'google_chat', ARRAY['messages'], 430),
    ('gmail', 'Gmail', 'Pull email threads and customer language into coaching', 'messaging', 'personal', 'oauth2', 'workspace', 'google_gmail', ARRAY['email'], 440),
    ('outlook_mail', 'Outlook Mail', 'Pull Outlook mail for customer communication context', 'messaging', 'personal', 'oauth2', 'workspace', 'outlook', ARRAY['email'], 450),
    ('google_drive', 'Google Drive', 'Sync files and activity from Google Drive', 'knowledge', 'workspace', 'oauth2', 'workspace', 'google_drive', ARRAY['files','docs'], 510),
    ('notion', 'Notion', 'Sync playbooks and knowledge pages', 'knowledge', 'workspace', 'oauth2', 'none', NULL, ARRAY['docs'], 520),
    ('confluence', 'Confluence', 'Sync wiki pages and enablement docs', 'knowledge', 'workspace', 'oauth2', 'none', NULL, ARRAY['docs'], 530),
    ('seismic', 'Seismic', 'Sales content and playbooks', 'knowledge', 'workspace', 'oauth2', 'none', NULL, ARRAY['content'], 540),
    ('highspot', 'Highspot', 'Enablement content and pitch guidance', 'knowledge', 'workspace', 'oauth2', 'none', NULL, ARRAY['content'], 550),
    ('sharepoint', 'SharePoint', 'Sync SharePoint libraries and files', 'knowledge', 'workspace', 'oauth2', 'none', NULL, ARRAY['files','docs'], 560),
    ('workday_learning', 'Workday Learning', 'Learning assignments and completions', 'lms', 'workspace', 'oauth2', 'none', NULL, ARRAY['learning'], 610),
    ('mindtickle', 'Mindtickle', 'Readiness programs and certifications', 'lms', 'workspace', 'oauth2', 'none', NULL, ARRAY['learning'], 620),
    ('workramp', 'WorkRamp', 'Enablement courses and academies', 'lms', 'workspace', 'oauth2', 'none', NULL, ARRAY['learning'], 630),
    ('lessonly', 'Lessonly', 'Practice lessons and assignments', 'lms', 'workspace', 'api_key', 'none', NULL, ARRAY['learning'], 640),
    ('scorm_export', 'SCORM Export', 'Export Hatch courses as SCORM packages', 'lms', 'workspace', 'api_key', 'builtin', 'scorm_export', ARRAY['export'], 650),
    ('okta_sso', 'Okta SSO/SCIM', 'SSO login and user provisioning', 'identity', 'workspace', 'oauth2', 'none', NULL, ARRAY['sso','scim'], 710),
    ('google_workspace_sso', 'Google Workspace SSO', 'Google identity for SalesNest sign-in', 'identity', 'workspace', 'oauth2', 'none', NULL, ARRAY['sso'], 720),
    ('custom_webhooks', 'Custom Webhooks', 'Inbound HMAC-signed events into SalesNest', 'identity', 'workspace', 'api_key', 'builtin', 'custom_webhooks', ARRAY['webhooks'], 730),
    ('data_export_api', 'Data Export API', 'Scoped API access for warehouse exports', 'identity', 'workspace', 'api_key', 'builtin', 'data_export_api', ARRAY['export','api'], 740),
    ('salesnest_mcp', 'SalesNest MCP Server', 'Remote MCP endpoint for Cursor, Claude, ChatGPT, and VS Code', 'mcp', 'workspace', 'api_key', 'builtin', 'salesnest_mcp', ARRAY['mcp','tools'], 750)
ON CONFLICT (provider) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    auth_scope = EXCLUDED.auth_scope,
    auth_type = EXCLUDED.auth_type,
    engine = EXCLUDED.engine,
    engine_provider = EXCLUDED.engine_provider,
    capabilities = EXCLUDED.capabilities,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();

ALTER TABLE integration_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS catalog_read ON integration_catalog;
CREATE POLICY catalog_read ON integration_catalog FOR SELECT USING (true);

GRANT SELECT ON integration_catalog TO authenticated, anon, service_role;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE integrations;
  EXCEPTION WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE integration_webhook_events;
  EXCEPTION WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE audit_logs;
  EXCEPTION WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
  END;
END $$;
