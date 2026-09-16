-- Enterprise governance: tenant-keyed RLS, vector namespaces, immutable artifact lineage.
-- Safe to re-run. The API postgres role typically bypasses RLS (superuser / table owner);
-- these policies bind authenticated/anon PostgREST access and any future non-bypass role
-- that sets `app.current_org_id` or presents a JWT whose profile has organization_id.

-- ---------------------------------------------------------------------------
-- Tenant helper
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_organization_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  oid uuid;
BEGIN
  BEGIN
    oid := NULLIF(btrim(current_setting('app.current_org_id', true)), '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    oid := NULL;
  END;
  IF oid IS NOT NULL THEN
    RETURN oid;
  END IF;
  BEGIN
    SELECT p.organization_id INTO oid
    FROM public.profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;
  EXCEPTION WHEN undefined_function THEN
    RETURN NULL;
  WHEN undefined_table THEN
    RETURN NULL;
  END;
  RETURN oid;
END;
$$;

CREATE OR REPLACE FUNCTION public._enable_org_rls(p_table text, p_org_col text DEFAULT 'organization_id')
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('%I.%I', 'public', p_table)) IS NULL THEN
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', p_table);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON public.%I FOR ALL
       USING (%I = public.current_organization_id())
       WITH CHECK (%I = public.current_organization_id())',
    p_table, p_org_col, p_org_col
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._enable_parent_org_rls(
  p_table text,
  p_parent text,
  p_fk text,
  p_parent_pk text DEFAULT 'id'
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('%I.%I', 'public', p_table)) IS NULL THEN
    RETURN;
  END IF;
  IF to_regclass(format('%I.%I', 'public', p_parent)) IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = p_parent
       AND column_name = 'organization_id'
  ) THEN
    RAISE NOTICE
      '_enable_parent_org_rls skipped: public.% has no organization_id (child %)',
      p_parent, p_table;
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', p_table);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON public.%I FOR ALL
       USING (EXISTS (
         SELECT 1 FROM public.%I p
          WHERE p.%I = %I.%I
            AND p.organization_id = public.current_organization_id()
       ))
       WITH CHECK (EXISTS (
         SELECT 1 FROM public.%I p
          WHERE p.%I = %I.%I
            AND p.organization_id = public.current_organization_id()
       ))',
    p_table,
    p_parent, p_parent_pk, p_table, p_fk,
    p_parent, p_parent_pk, p_table, p_fk
  );
END;
$$;

-- Child → mid table (no org column) → org parent (e.g. content_blocks → modules → courses).
CREATE OR REPLACE FUNCTION public._enable_grandparent_org_rls(
  p_table text,
  p_mid text,
  p_fk text,
  p_org_parent text,
  p_mid_fk text,
  p_mid_pk text DEFAULT 'id',
  p_org_pk text DEFAULT 'id'
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('%I.%I', 'public', p_table)) IS NULL THEN
    RETURN;
  END IF;
  IF to_regclass(format('%I.%I', 'public', p_mid)) IS NULL THEN
    RETURN;
  END IF;
  IF to_regclass(format('%I.%I', 'public', p_org_parent)) IS NULL THEN
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', p_table);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON public.%I FOR ALL
       USING (EXISTS (
         SELECT 1
           FROM public.%I m
           JOIN public.%I o ON o.%I = m.%I
          WHERE m.%I = %I.%I
            AND o.organization_id = public.current_organization_id()
       ))
       WITH CHECK (EXISTS (
         SELECT 1
           FROM public.%I m
           JOIN public.%I o ON o.%I = m.%I
          WHERE m.%I = %I.%I
            AND o.organization_id = public.current_organization_id()
       ))',
    p_table,
    p_mid, p_org_parent, p_org_pk, p_mid_fk,
    p_mid_pk, p_table, p_fk,
    p_mid, p_org_parent, p_org_pk, p_mid_fk,
    p_mid_pk, p_table, p_fk
  );
END;
$$;

SELECT public._enable_org_rls('company_dna');
SELECT public._enable_org_rls('hatch_courses');
SELECT public._enable_org_rls('hatch_config');
SELECT public._enable_org_rls('hatch_enrollments');
SELECT public._enable_org_rls('hatch_module_generation_jobs');
SELECT public._enable_org_rls('hatch_library_course_generation_jobs');
SELECT public._enable_org_rls('hatch_module_video_jobs');
SELECT public._enable_org_rls('hatch_placement_config');
SELECT public._enable_org_rls('crm_connections');
SELECT public._enable_org_rls('support_conversations');
SELECT public._enable_org_rls('support_messages');
SELECT public._enable_org_rls('support_tickets');
SELECT public._enable_org_rls('workspace_connections');
SELECT public._enable_org_rls('workspace_user_connections');
SELECT public._enable_org_rls('workspace_ingest_events');
SELECT public._enable_org_rls('workspace_document_chunks');
SELECT public._enable_org_rls('workspace_sync_runs');
SELECT public._enable_org_rls('org_mcp_tool_registry');
SELECT public._enable_org_rls('agent_memory_entries');
SELECT public._enable_org_rls('workspace_coaching_alerts');
SELECT public._enable_org_rls('workspace_identity_links');
SELECT public._enable_org_rls('team_invitations');
SELECT public._enable_org_rls('team_invite_links');
SELECT public._enable_org_rls('organization_onboarding');
SELECT public._enable_org_rls('leads');
SELECT public._enable_org_rls('rep_flags');
SELECT public._enable_org_rls('rep_personal_setup');
SELECT public._enable_org_rls('playground_scenarios');
SELECT public._enable_org_rls('call_capture_connections');
SELECT public._enable_org_rls('captured_calls');

SELECT public._enable_parent_org_rls('hatch_modules', 'hatch_courses', 'course_id');
SELECT public._enable_grandparent_org_rls(
  'hatch_module_content_blocks', 'hatch_modules', 'module_id', 'hatch_courses', 'course_id'
);
SELECT public._enable_grandparent_org_rls(
  'hatch_module_snapshots', 'hatch_modules', 'module_id', 'hatch_courses', 'course_id'
);
SELECT public._enable_parent_org_rls('hatch_course_conversations', 'hatch_courses', 'course_id');
SELECT public._enable_parent_org_rls('hatch_placement_attempts', 'hatch_enrollments', 'enrollment_id');

-- Profiles: a user always sees their own row (onboarding before org exists).
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON public.profiles;
  DROP POLICY IF EXISTS profiles_self_or_org ON public.profiles;
  CREATE POLICY profiles_self_or_org ON public.profiles FOR ALL
    USING (
      id = auth.uid()
      OR (organization_id IS NOT NULL AND organization_id = public.current_organization_id())
    )
    WITH CHECK (
      id = auth.uid()
      OR (organization_id IS NOT NULL AND organization_id = public.current_organization_id())
    );
EXCEPTION WHEN undefined_function THEN
  -- Local Postgres without auth.uid(): skip JWT policy; GUC-only policies still apply elsewhere.
  NULL;
END $$;

-- ---------------------------------------------------------------------------
-- Vector store namespaces (onboarding RAG + workspace chunks)
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS onboarding_rag_chunks
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS vector_namespace TEXT;

ALTER TABLE IF EXISTS onboarding_rag_documents
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS vector_namespace TEXT;

ALTER TABLE IF EXISTS onboarding_rag_jobs
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS vector_namespace TEXT;

ALTER TABLE IF EXISTS workspace_document_chunks
  ADD COLUMN IF NOT EXISTS vector_namespace TEXT;

UPDATE onboarding_rag_chunks
   SET vector_namespace = 'session:' || session_id
 WHERE vector_namespace IS NULL AND session_id IS NOT NULL;

UPDATE onboarding_rag_documents
   SET vector_namespace = 'session:' || session_id
 WHERE vector_namespace IS NULL AND session_id IS NOT NULL;

UPDATE onboarding_rag_jobs
   SET vector_namespace = 'session:' || session_id
 WHERE vector_namespace IS NULL AND session_id IS NOT NULL;

UPDATE workspace_document_chunks
   SET vector_namespace = 'org:' || organization_id::text
 WHERE vector_namespace IS NULL AND organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_onboarding_rag_chunks_namespace
  ON onboarding_rag_chunks (vector_namespace);

CREATE INDEX IF NOT EXISTS idx_onboarding_rag_chunks_org
  ON onboarding_rag_chunks (organization_id)
  WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_workspace_document_chunks_namespace
  ON workspace_document_chunks (vector_namespace);

-- Claimed RAG rows are tenant-keyed; unclaimed (pre-org) rows stay session-only via the API.
DO $$
BEGIN
  IF to_regclass('public.onboarding_rag_chunks') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE public.onboarding_rag_chunks ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON public.onboarding_rag_chunks;
  CREATE POLICY tenant_isolation ON public.onboarding_rag_chunks FOR ALL
    USING (
      organization_id IS NOT NULL
      AND organization_id = public.current_organization_id()
    )
    WITH CHECK (
      organization_id IS NOT NULL
      AND organization_id = public.current_organization_id()
    );
END $$;

DO $$
BEGIN
  IF to_regclass('public.onboarding_rag_documents') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE public.onboarding_rag_documents ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON public.onboarding_rag_documents;
  CREATE POLICY tenant_isolation ON public.onboarding_rag_documents FOR ALL
    USING (
      organization_id IS NOT NULL
      AND organization_id = public.current_organization_id()
    )
    WITH CHECK (
      organization_id IS NOT NULL
      AND organization_id = public.current_organization_id()
    );
END $$;

-- ---------------------------------------------------------------------------
-- Immutable source versions + generated artifact lineage
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS source_document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    source_kind TEXT NOT NULL,
    source_key TEXT NOT NULL,
    version INTEGER NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    filename TEXT,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, source_kind, source_key, version)
);

CREATE INDEX IF NOT EXISTS idx_source_document_versions_org_hash
  ON source_document_versions (organization_id, content_hash);

CREATE TABLE IF NOT EXISTS generated_artifact_lineage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    artifact_kind TEXT NOT NULL,
    artifact_id UUID NOT NULL,
    source_version_id UUID NOT NULL REFERENCES source_document_versions(id),
    source_hash VARCHAR(64) NOT NULL,
    source_version INTEGER NOT NULL,
    snapshot JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generated_artifact_lineage_artifact
  ON generated_artifact_lineage (organization_id, artifact_kind, artifact_id);

CREATE INDEX IF NOT EXISTS idx_generated_artifact_lineage_source
  ON generated_artifact_lineage (source_version_id);

CREATE OR REPLACE FUNCTION public.deny_lineage_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'generated_artifact_lineage is append-only';
END;
$$;

DROP TRIGGER IF EXISTS generated_artifact_lineage_immutable ON generated_artifact_lineage;
CREATE TRIGGER generated_artifact_lineage_immutable
  BEFORE UPDATE OR DELETE ON generated_artifact_lineage
  FOR EACH ROW EXECUTE PROCEDURE public.deny_lineage_mutation();

DROP TRIGGER IF EXISTS source_document_versions_immutable ON source_document_versions;
CREATE TRIGGER source_document_versions_immutable
  BEFORE UPDATE OR DELETE ON source_document_versions
  FOR EACH ROW EXECUTE PROCEDURE public.deny_lineage_mutation();

SELECT public._enable_org_rls('source_document_versions');
SELECT public._enable_org_rls('generated_artifact_lineage');
