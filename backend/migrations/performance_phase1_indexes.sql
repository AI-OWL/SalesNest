-- Phase 1 performance indexes.
-- Use CONCURRENTLY in production rollout tooling if running on large tables.

CREATE INDEX IF NOT EXISTS idx_profiles_organization_id ON profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_profiles_org_role ON profiles(organization_id, role);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON profiles(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_user_id ON leads(user_id);
CREATE INDEX IF NOT EXISTS idx_leads_organization_id ON leads(organization_id);
CREATE INDEX IF NOT EXISTS idx_leads_user_enrichment ON leads(user_id, enrichment_status);
CREATE INDEX IF NOT EXISTS idx_leads_user_source ON leads(user_id, source, source_id);

CREATE INDEX IF NOT EXISTS idx_training_sessions_user_id ON training_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_persona_id ON training_sessions(persona_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_lead_id ON training_sessions(lead_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_user_status_completed
    ON training_sessions(user_id, status, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_session_transcripts_session_id ON session_transcripts(session_id);

CREATE INDEX IF NOT EXISTS idx_crm_connections_org_provider ON crm_connections(organization_id, provider);
CREATE INDEX IF NOT EXISTS idx_playground_scenarios_org ON playground_scenarios(organization_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_session_skill ON ai_analyses(session_id, skill_id);
CREATE INDEX IF NOT EXISTS idx_manager_feedbacks_session_skill ON manager_feedbacks(session_id, skill_id);
