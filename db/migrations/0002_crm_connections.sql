-- CRM Connections Migration
-- Stores OAuth tokens and connection state for CRM integrations

-- ============================================
-- CRM CONNECTIONS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS crm_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,

    -- Provider identification: 'hubspot', 'salesforce', 'followupboss'
    provider TEXT NOT NULL CHECK (provider IN ('hubspot', 'salesforce', 'followupboss')),

    -- Connection status
    status TEXT NOT NULL DEFAULT 'disconnected'
        CHECK (status IN ('disconnected', 'connected', 'error', 'syncing')),

    -- Encrypted credentials (JSON structure varies by provider)
    -- HubSpot/Salesforce: { access_token, refresh_token, expires_at, instance_url? }
    -- Follow Up Boss: { api_key, system, system_key }
    credentials_encrypted BYTEA,

    -- Sync metadata
    last_sync_at TIMESTAMP WITH TIME ZONE,
    last_sync_status TEXT CHECK (last_sync_status IN ('success', 'partial', 'failed')),
    last_sync_leads_count INTEGER DEFAULT 0,
    last_sync_error TEXT,

    -- Custom field mapping configuration
    field_mapping JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),

    -- One connection per provider per organization
    UNIQUE(organization_id, provider)
);

COMMENT ON TABLE crm_connections IS 'CRM integration connections per organization';
COMMENT ON COLUMN crm_connections.credentials_encrypted IS 'Fernet-encrypted OAuth tokens or API keys';
COMMENT ON COLUMN crm_connections.field_mapping IS 'Custom field mappings from CRM fields to Lead fields';

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX IF NOT EXISTS idx_crm_connections_org_id ON crm_connections(organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_connections_provider ON crm_connections(provider);
CREATE INDEX IF NOT EXISTS idx_crm_connections_status ON crm_connections(status);

-- ============================================
-- TRIGGER FOR updated_at
-- ============================================

-- Use existing update_updated_at_column function if available, otherwise create it
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'update_updated_at_column') THEN
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $func$
        BEGIN
            NEW.updated_at = timezone('utc'::text, now());
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql;
    END IF;
END
$$;

CREATE TRIGGER update_crm_connections_updated_at
    BEFORE UPDATE ON crm_connections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
