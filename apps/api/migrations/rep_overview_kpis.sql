-- Rep Overview KPIs (/api/overview/kpis): weekly practice goals, cached AI focus tips,
-- and Supabase Realtime change signals. Idempotent. Safe to re-run.

-- Scored sessions per week. A row with rep_id NULL applies to the whole organization;
-- a row for one rep overrides it. No row means no goal has been set.
CREATE TABLE IF NOT EXISTS rep_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rep_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    weekly_goal INTEGER NOT NULL CHECK (weekly_goal BETWEEN 1 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_goals_rep
    ON rep_goals (org_id, rep_id) WHERE rep_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_goals_org
    ON rep_goals (org_id) WHERE rep_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_rep_goals_org_rep_created
    ON rep_goals (org_id, rep_id, created_at DESC);

-- One AI focus tip per rep and latest scored activity. source_session_id points at
-- training_sessions or unified_sessions, so it has no foreign key.
-- focus_tip stays NULL while a worker holds the claim or after a failed attempt.
CREATE TABLE IF NOT EXISTS rep_kpi_insights (
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    source_session_id UUID NOT NULL,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    skill_key VARCHAR(32) NOT NULL,
    skill_score INTEGER NOT NULL CHECK (skill_score BETWEEN 0 AND 100),
    focus_tip VARCHAR(160),
    model VARCHAR(80),
    attempts INTEGER NOT NULL DEFAULT 1,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (rep_id, source_session_id)
);
CREATE INDEX IF NOT EXISTS idx_rep_kpi_insights_org_rep_created
    ON rep_kpi_insights (org_id, rep_id, created_at DESC);

-- Content-free "something changed" signal for sources the browser can't subscribe to:
-- no rep column (session_scores, hatch_module_progress) or private columns such as
-- manager notes (unified_sessions).
CREATE TABLE IF NOT EXISTS rep_kpi_changes (
    rep_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_rep_kpi_changes_org_rep_changed
    ON rep_kpi_changes (org_id, rep_id, changed_at DESC);

-- Existing sources. training_sessions has no org column; it is scoped through profiles.
CREATE INDEX IF NOT EXISTS idx_sessions_user_created
    ON training_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unified_sessions_org_rep_created
    ON unified_sessions (organization_id, sales_rep_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hatch_enrollments_org_user_created
    ON hatch_enrollments (organization_id, user_id, created_at DESC);

CREATE OR REPLACE FUNCTION rep_kpi_signal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path FROM CURRENT AS $$
DECLARE
    target_rep UUID;
    target_org UUID;
BEGIN
    -- A missed live update must never fail the write that caused it.
    BEGIN
        IF TG_TABLE_NAME = 'session_scores' THEN
            SELECT t.user_id INTO target_rep FROM training_sessions t WHERE t.id = NEW.session_id;
        ELSIF TG_TABLE_NAME = 'session_report_cards' THEN
            target_rep := NEW.user_id;
        ELSIF TG_TABLE_NAME = 'unified_sessions' THEN
            IF NEW.state NOT IN ('PENDING_REP_REVIEW', 'RELEASED_TO_ADMIN') THEN
                RETURN NULL;
            END IF;
            target_rep := NEW.sales_rep_id;
            target_org := NEW.organization_id;
        ELSIF TG_TABLE_NAME = 'hatch_module_progress' THEN
            SELECT e.user_id, e.organization_id INTO target_rep, target_org
            FROM hatch_enrollments e WHERE e.id = NEW.enrollment_id;
        ELSIF TG_TABLE_NAME = 'course_lesson_progress' THEN
            target_rep := NEW.user_id;
            target_org := NEW.organization_id;
        ELSIF TG_TABLE_NAME = 'rep_kpi_insights' THEN
            target_rep := NEW.rep_id;
            target_org := NEW.org_id;
        END IF;

        IF target_rep IS NULL THEN
            RETURN NULL;
        END IF;
        IF target_org IS NULL THEN
            SELECT p.organization_id INTO target_org FROM profiles p WHERE p.id = target_rep;
        END IF;
        IF target_org IS NULL THEN
            RETURN NULL;
        END IF;

        INSERT INTO rep_kpi_changes AS c (rep_id, org_id, changed_at)
        VALUES (target_rep, target_org, clock_timestamp())
        ON CONFLICT (rep_id) DO UPDATE
            SET org_id = EXCLUDED.org_id, changed_at = EXCLUDED.changed_at
            WHERE c.changed_at < transaction_timestamp() OR c.org_id <> EXCLUDED.org_id;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'rep_kpi_signal skipped on %: %', TG_TABLE_NAME, SQLERRM;
    END;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION rep_kpi_signal() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON session_scores;
CREATE TRIGGER trg_rep_kpi_signal AFTER INSERT OR UPDATE OF overall_score, objection_handling_score
    ON session_scores FOR EACH ROW EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON session_report_cards;
CREATE TRIGGER trg_rep_kpi_signal AFTER INSERT OR UPDATE OF overall_score, metrics_json
    ON session_report_cards FOR EACH ROW EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON unified_sessions;
CREATE TRIGGER trg_rep_kpi_signal AFTER INSERT OR UPDATE OF state, ai_analysis
    ON unified_sessions FOR EACH ROW EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON hatch_module_progress;
CREATE TRIGGER trg_rep_kpi_signal AFTER UPDATE OF status
    ON hatch_module_progress FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal_ins ON hatch_module_progress;
CREATE TRIGGER trg_rep_kpi_signal_ins AFTER INSERT
    ON hatch_module_progress FOR EACH ROW
    WHEN (NEW.status = 'completed') EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON course_lesson_progress;
CREATE TRIGGER trg_rep_kpi_signal AFTER INSERT OR UPDATE OF status, needs_retry
    ON course_lesson_progress FOR EACH ROW EXECUTE FUNCTION rep_kpi_signal();
DROP TRIGGER IF EXISTS trg_rep_kpi_signal ON rep_kpi_insights;
CREATE TRIGGER trg_rep_kpi_signal AFTER UPDATE OF focus_tip
    ON rep_kpi_insights FOR EACH ROW
    WHEN (NEW.focus_tip IS NOT NULL) EXECUTE FUNCTION rep_kpi_signal();

-- RLS: reps may read their own rows. Only the API writes.
ALTER TABLE rep_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE rep_kpi_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE rep_kpi_changes ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    own TEXT := 'rep_id = (SELECT auth.uid()) AND org_id = '
        '(SELECT p.organization_id FROM profiles p WHERE p.id = (SELECT auth.uid()))';
    t TEXT;
BEGIN
    IF to_regprocedure('auth.uid()') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        RETURN; -- plain Postgres: RLS stays on with no client access
    END IF;

    FOREACH t IN ARRAY ARRAY['rep_goals', 'rep_kpi_insights', 'rep_kpi_changes'] LOOP
        EXECUTE format('REVOKE ALL ON %I FROM authenticated', t);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', t);
        END IF;
        EXECUTE format('GRANT SELECT ON %I TO authenticated', t);
        EXECUTE format('DROP POLICY IF EXISTS rep_reads_own ON %I', t);
    END LOOP;

    EXECUTE format('CREATE POLICY rep_reads_own ON rep_kpi_insights FOR SELECT TO authenticated USING (%s)', own);
    EXECUTE format('CREATE POLICY rep_reads_own ON rep_kpi_changes FOR SELECT TO authenticated USING (%s)', own);
    CREATE POLICY rep_reads_own ON rep_goals FOR SELECT TO authenticated USING (
        (rep_id IS NULL OR rep_id = (SELECT auth.uid()))
        AND org_id = (SELECT p.organization_id FROM profiles p WHERE p.id = (SELECT auth.uid()))
    );

    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND NOT puballtables) THEN
        FOREACH t IN ARRAY ARRAY['training_sessions', 'hatch_enrollments', 'rep_kpi_changes'] LOOP
            -- Never publish a table whose rows aren't protected by RLS.
            IF (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass(t))
               AND NOT EXISTS (
                   SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime'
                     AND schemaname = current_schema() AND tablename = t
               ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
