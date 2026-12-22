-- Adaptive Knowledge Testing & Spaced Review (Phase 1)
-- Idempotent. Depends on: organizations, profiles, hatch_courses, hatch_modules.
--
-- Rollback (manual, destructive):
--   DROP FUNCTION IF EXISTS ar_due_items(UUID, INT);
--   DROP FUNCTION IF EXISTS ar_weak_items(UUID, INT);
--   DROP TABLE IF EXISTS ar_attempts CASCADE;
--   DROP TABLE IF EXISTS ar_review_sessions CASCADE;
--   DROP TABLE IF EXISTS ar_user_item_state CASCADE;
--   DROP TABLE IF EXISTS ar_user_concept_mastery CASCADE;
--   DROP TABLE IF EXISTS ar_item_concepts CASCADE;
--   DROP TABLE IF EXISTS ar_concept_prerequisites CASCADE;
--   DROP TABLE IF EXISTS ar_questions CASCADE;
--   DROP TABLE IF EXISTS ar_knowledge_items CASCADE;
--   DROP TABLE IF EXISTS ar_concepts CASCADE;
--   DROP TABLE IF EXISTS ar_notification_queue CASCADE;
--   DROP TABLE IF EXISTS ar_notification_preferences CASCADE;
--   DROP TABLE IF EXISTS ar_llm_usage_log CASCADE;
--   DROP TABLE IF EXISTS ar_llm_cache CASCADE;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Concepts & knowledge items
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ar_concepts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ar_concepts_name_nonempty CHECK (btrim(name) <> '')
);

CREATE INDEX IF NOT EXISTS ix_ar_concepts_org ON ar_concepts (organization_id);
CREATE INDEX IF NOT EXISTS ix_ar_concepts_course ON ar_concepts (course_id)
    WHERE course_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ar_concept_prerequisites (
    concept_id UUID NOT NULL REFERENCES ar_concepts(id) ON DELETE CASCADE,
    prerequisite_id UUID NOT NULL REFERENCES ar_concepts(id) ON DELETE CASCADE,
    PRIMARY KEY (concept_id, prerequisite_id),
    CONSTRAINT ar_concept_prereq_no_self CHECK (concept_id <> prerequisite_id)
);

CREATE TABLE IF NOT EXISTS ar_knowledge_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    lesson_id UUID REFERENCES hatch_modules(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    source_text TEXT NOT NULL DEFAULT '',
    difficulty SMALLINT NOT NULL DEFAULT 3,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ar_knowledge_items_title_nonempty CHECK (btrim(title) <> ''),
    CONSTRAINT ar_knowledge_items_difficulty_check CHECK (difficulty BETWEEN 1 AND 5),
    CONSTRAINT ar_knowledge_items_status_check CHECK (status IN ('draft', 'published'))
);

CREATE INDEX IF NOT EXISTS ix_ar_knowledge_items_org ON ar_knowledge_items (organization_id);
CREATE INDEX IF NOT EXISTS ix_ar_knowledge_items_course ON ar_knowledge_items (course_id)
    WHERE course_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ar_knowledge_items_lesson ON ar_knowledge_items (lesson_id)
    WHERE lesson_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ar_knowledge_items_status ON ar_knowledge_items (organization_id, status);

CREATE TABLE IF NOT EXISTS ar_item_concepts (
    item_id UUID NOT NULL REFERENCES ar_knowledge_items(id) ON DELETE CASCADE,
    concept_id UUID NOT NULL REFERENCES ar_concepts(id) ON DELETE CASCADE,
    PRIMARY KEY (item_id, concept_id)
);

CREATE INDEX IF NOT EXISTS ix_ar_item_concepts_concept ON ar_item_concepts (concept_id);

-- ---------------------------------------------------------------------------
-- Questions (answer keys live in payload; never ship to client)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ar_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES ar_knowledge_items(id) ON DELETE CASCADE,
    format TEXT NOT NULL,
    prompt TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    explanation TEXT,
    difficulty SMALLINT NOT NULL DEFAULT 3,
    source TEXT NOT NULL DEFAULT 'authored',
    review_status TEXT NOT NULL DEFAULT 'pending',
    quality_score REAL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ar_questions_format_check CHECK (
        format IN (
            'mcq_single', 'mcq_multi', 'true_false', 'match_pairs',
            'fill_blank', 'word_bank', 'order_steps',
            'short_text',
            'scenario_choice', 'spot_the_mistake',
            'scenario_open', 'explain_in_own_words'
        )
    ),
    CONSTRAINT ar_questions_source_check CHECK (source IN ('authored', 'llm')),
    CONSTRAINT ar_questions_review_status_check CHECK (
        review_status IN ('pending', 'approved', 'rejected')
    ),
    CONSTRAINT ar_questions_difficulty_check CHECK (difficulty BETWEEN 1 AND 5)
);

CREATE INDEX IF NOT EXISTS ix_ar_questions_item_format_status
    ON ar_questions (item_id, format, review_status);

-- ---------------------------------------------------------------------------
-- Per-user memory & sessions
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ar_user_item_state (
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES ar_knowledge_items(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    half_life_hours REAL NOT NULL DEFAULT 24,
    last_reviewed_at TIMESTAMPTZ,
    next_due_at TIMESTAMPTZ,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    avg_response_ms INTEGER,
    status TEXT NOT NULL DEFAULT 'new',
    algo_version INTEGER NOT NULL DEFAULT 1,
    last_format TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, item_id),
    CONSTRAINT ar_user_item_state_status_check CHECK (
        status IN ('new', 'learning', 'review', 'relearning', 'mastered')
    ),
    CONSTRAINT ar_user_item_state_half_life_check CHECK (half_life_hours > 0)
);

CREATE INDEX IF NOT EXISTS ix_ar_user_item_state_due
    ON ar_user_item_state (user_id, next_due_at);
CREATE INDEX IF NOT EXISTS ix_ar_user_item_state_org_user
    ON ar_user_item_state (organization_id, user_id);

CREATE TABLE IF NOT EXISTS ar_review_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    lesson_id UUID REFERENCES hatch_modules(id) ON DELETE SET NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    queue_state JSONB NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT ar_review_sessions_kind_check CHECK (
        kind IN (
            'warmup', 'due_review', 'mistakes', 'course_checkin',
            'mastery_test', 'cross_course', 'interleaved'
        )
    )
);

CREATE INDEX IF NOT EXISTS ix_ar_review_sessions_user
    ON ar_review_sessions (user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS ar_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES ar_review_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES ar_knowledge_items(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES ar_questions(id) ON DELETE CASCADE,
    format TEXT NOT NULL,
    correct BOOLEAN,
    score REAL,
    response_ms INTEGER,
    hint_used BOOLEAN NOT NULL DEFAULT FALSE,
    user_answer JSONB,
    llm_feedback JSONB,
    p_recall_before REAL,
    idempotency_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ar_attempts_idempotency
    ON ar_attempts (session_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_ar_attempts_user_created
    ON ar_attempts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_ar_attempts_session
    ON ar_attempts (session_id, created_at);

CREATE TABLE IF NOT EXISTS ar_user_concept_mastery (
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    concept_id UUID NOT NULL REFERENCES ar_concepts(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    mastery REAL NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, concept_id),
    CONSTRAINT ar_user_concept_mastery_range CHECK (mastery >= 0 AND mastery <= 1)
);

CREATE INDEX IF NOT EXISTS ix_ar_user_concept_mastery_user
    ON ar_user_concept_mastery (user_id, mastery);

-- ---------------------------------------------------------------------------
-- Notifications + LLM ops
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ar_notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    frequency TEXT NOT NULL DEFAULT 'daily',
    quiet_hours_start SMALLINT,
    quiet_hours_end SMALLINT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ar_notif_prefs_frequency_check CHECK (
        frequency IN ('off', 'daily', 'every_other_day', 'weekly')
    ),
    CONSTRAINT ar_notif_prefs_quiet_start CHECK (
        quiet_hours_start IS NULL OR (quiet_hours_start BETWEEN 0 AND 23)
    ),
    CONSTRAINT ar_notif_prefs_quiet_end CHECK (
        quiet_hours_end IS NULL OR (quiet_hours_end BETWEEN 0 AND 23)
    )
);

CREATE TABLE IF NOT EXISTS ar_notification_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    send_after TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ar_notification_queue_status_check CHECK (
        status IN ('pending', 'sent', 'cancelled', 'failed')
    )
);

CREATE INDEX IF NOT EXISTS ix_ar_notification_queue_due
    ON ar_notification_queue (status, send_after)
    WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS ar_llm_usage_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    purpose TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    latency_ms INTEGER,
    cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ar_llm_usage_log_user_day
    ON ar_llm_usage_log (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ar_llm_cache (
    key TEXT PRIMARY KEY,
    response JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ar_llm_cache_created ON ar_llm_cache (created_at);

-- ---------------------------------------------------------------------------
-- SQL helpers: due / weak items
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION ar_due_items(p_user_id UUID, p_limit INT DEFAULT 50)
RETURNS TABLE (
    item_id UUID,
    half_life_hours REAL,
    next_due_at TIMESTAMPTZ,
    status TEXT,
    p_recall REAL
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        s.item_id,
        s.half_life_hours,
        s.next_due_at,
        s.status,
        CASE
            WHEN s.last_reviewed_at IS NULL THEN 0.0::REAL
            WHEN s.half_life_hours <= 0 THEN 0.0::REAL
            ELSE (
                POWER(
                    2.0,
                    -(EXTRACT(EPOCH FROM (now() - s.last_reviewed_at)) / 3600.0)
                    / s.half_life_hours
                )
            )::REAL
        END AS p_recall
    FROM ar_user_item_state s
    JOIN ar_knowledge_items ki ON ki.id = s.item_id AND ki.status = 'published'
    WHERE s.user_id = p_user_id
      AND (
            s.next_due_at IS NULL
            OR s.next_due_at <= now()
            OR (
                s.last_reviewed_at IS NOT NULL
                AND s.half_life_hours > 0
                AND POWER(
                    2.0,
                    -(EXTRACT(EPOCH FROM (now() - s.last_reviewed_at)) / 3600.0)
                    / s.half_life_hours
                ) < 0.70
            )
      )
    ORDER BY p_recall ASC NULLS FIRST, s.next_due_at ASC NULLS FIRST
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 500));
$$;

CREATE OR REPLACE FUNCTION ar_weak_items(p_user_id UUID, p_limit INT DEFAULT 50)
RETURNS TABLE (
    item_id UUID,
    lapses INTEGER,
    wrong_count INTEGER,
    status TEXT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        s.item_id,
        s.lapses,
        s.wrong_count,
        s.status
    FROM ar_user_item_state s
    JOIN ar_knowledge_items ki ON ki.id = s.item_id AND ki.status = 'published'
    WHERE s.user_id = p_user_id
      AND (
            s.lapses >= 2
            OR s.status = 'relearning'
            OR (
                SELECT COUNT(*) = 2
                       AND COUNT(*) FILTER (WHERE recent.correct IS NOT TRUE) = 2
                FROM (
                    SELECT a.correct
                    FROM ar_attempts a
                    WHERE a.user_id = p_user_id AND a.item_id = s.item_id
                    ORDER BY a.created_at DESC
                    LIMIT 2
                ) recent
            )
      )
    ORDER BY s.lapses DESC, s.wrong_count DESC, s.updated_at DESC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 500));
$$;

-- ---------------------------------------------------------------------------
-- RLS (defense in depth; FastAPI remains authority)
-- ---------------------------------------------------------------------------

ALTER TABLE ar_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_concept_prerequisites ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_item_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_user_item_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_review_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_user_concept_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_llm_usage_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_llm_cache ENABLE ROW LEVEL SECURITY;

-- Policies use auth.uid() when the Supabase auth schema exists; otherwise skip
-- (local Postgres without Supabase still gets tables; API uses service DB role).
DO $$
BEGIN
    IF to_regprocedure('auth.uid()') IS NULL THEN
        RAISE NOTICE 'adaptive_review: auth.uid() missing — skipping RLS policies';
        RETURN;
    END IF;

    -- Content reads
    EXECUTE 'DROP POLICY IF EXISTS ar_concepts_select_auth ON ar_concepts';
    EXECUTE 'CREATE POLICY ar_concepts_select_auth ON ar_concepts FOR SELECT USING (true)';

    EXECUTE 'DROP POLICY IF EXISTS ar_knowledge_items_select_auth ON ar_knowledge_items';
    EXECUTE 'CREATE POLICY ar_knowledge_items_select_auth ON ar_knowledge_items FOR SELECT USING (true)';

    EXECUTE 'DROP POLICY IF EXISTS ar_questions_select_approved ON ar_questions';
    EXECUTE 'CREATE POLICY ar_questions_select_approved ON ar_questions FOR SELECT USING (review_status = ''approved'')';

    EXECUTE 'DROP POLICY IF EXISTS ar_item_concepts_select_auth ON ar_item_concepts';
    EXECUTE 'CREATE POLICY ar_item_concepts_select_auth ON ar_item_concepts FOR SELECT USING (true)';

    EXECUTE 'DROP POLICY IF EXISTS ar_concept_prerequisites_select_auth ON ar_concept_prerequisites';
    EXECUTE 'CREATE POLICY ar_concept_prerequisites_select_auth ON ar_concept_prerequisites FOR SELECT USING (true)';

    -- User-owned
    EXECUTE 'DROP POLICY IF EXISTS ar_user_item_state_own ON ar_user_item_state';
    EXECUTE $p$CREATE POLICY ar_user_item_state_own ON ar_user_item_state
        FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_review_sessions_own ON ar_review_sessions';
    EXECUTE $p$CREATE POLICY ar_review_sessions_own ON ar_review_sessions
        FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_attempts_own ON ar_attempts';
    EXECUTE $p$CREATE POLICY ar_attempts_own ON ar_attempts
        FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_user_concept_mastery_own ON ar_user_concept_mastery';
    EXECUTE $p$CREATE POLICY ar_user_concept_mastery_own ON ar_user_concept_mastery
        FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_notification_preferences_own ON ar_notification_preferences';
    EXECUTE $p$CREATE POLICY ar_notification_preferences_own ON ar_notification_preferences
        FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_notification_queue_own ON ar_notification_queue';
    EXECUTE $p$CREATE POLICY ar_notification_queue_own ON ar_notification_queue
        FOR SELECT USING (user_id = auth.uid())$p$;

    EXECUTE 'DROP POLICY IF EXISTS ar_llm_usage_log_own ON ar_llm_usage_log';
    EXECUTE $p$CREATE POLICY ar_llm_usage_log_own ON ar_llm_usage_log
        FOR SELECT USING (user_id IS NULL OR user_id = auth.uid())$p$;
END $$;
