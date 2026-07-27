-- Support Agent: tenant-scoped chat + Jira tickets
-- Apply with your usual migration path (Supabase SQL editor or migrate runner).

CREATE TABLE IF NOT EXISTS support_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NOT NULL REFERENCES profiles(id),
  role VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_support_conversations_org
  ON support_conversations (organization_id);
CREATE INDEX IF NOT EXISTS ix_support_conversations_user
  ON support_conversations (user_id);

CREATE TABLE IF NOT EXISTS support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES support_conversations(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  role VARCHAR(16) NOT NULL,
  content TEXT NOT NULL,
  meta JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_support_messages_conversation
  ON support_messages (conversation_id);
CREATE INDEX IF NOT EXISTS ix_support_messages_org
  ON support_messages (organization_id);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NOT NULL REFERENCES profiles(id),
  conversation_id UUID REFERENCES support_conversations(id) ON DELETE SET NULL,
  priority VARCHAR(8) NOT NULL DEFAULT 'P2',
  summary VARCHAR(512) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  jira_key VARCHAR(64),
  jira_url VARCHAR(1024),
  slack_notified VARCHAR(8) NOT NULL DEFAULT 'no',
  meta JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_support_tickets_org
  ON support_tickets (organization_id);
CREATE INDEX IF NOT EXISTS ix_support_tickets_user
  ON support_tickets (user_id);
