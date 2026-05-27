-- =============================================================================
-- DBA: DELETE ALL USERS (public user graph + auth)
-- =============================================================================
-- WARNING: Irreversible. Removes every row in user-owned tables and all
--          public.profiles, then clears Supabase auth users.
--          Organizations, Hatch course *definitions* (hatch_courses / hatch_modules /
--          hatch_module_content_blocks), personas, CRM connections, company_dna, etc.
--          are NOT removed — only user-scoped data below.
--
-- session_feedback / session_report_cards: skipped if tables are missing (migrations optional).
--
-- Run as: psql $DATABASE_URL -v ON_ERROR_STOP=1 -f dba_delete_all_users.sql
-- Or Supabase SQL Editor (single transaction recommended).
--
-- Verify audit_logs column names (actor_profile_id vs legacy actor_id) — see README.
-- =============================================================================

BEGIN;

-- ── 1. Hatch / voice practice: anything pointing at training_sessions ───────
DELETE FROM hatch_call_attempts;

DELETE FROM manager_feedbacks;
DELETE FROM ai_analyses;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'session_feedback') THEN
    DELETE FROM session_feedback;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'session_report_cards') THEN
    DELETE FROM session_report_cards;
  END IF;
END $$;
DELETE FROM session_scores;
DELETE FROM session_transcripts;
DELETE FROM training_sessions;

DELETE FROM skill_scores;

-- ── 2. Analytics schema (optional — skip if schema missing) ────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'analytics') THEN
    DELETE FROM analytics.quiz_answer_analysis;
    DELETE FROM analytics.block_engagement;
    DELETE FROM analytics.learning_events;
    DELETE FROM analytics.learning_sessions;
  END IF;
END $$;

-- ── 3. Hatch enrollments / jobs / flags / personal setup ────────────────────
DELETE FROM hatch_module_generation_jobs;
DELETE FROM hatch_placement_attempts;

-- Enrollment subtree: hatch_module_progress, hatch_quiz_attempts, hatch_call_attempts (already emptied)
DELETE FROM hatch_enrollments;

DELETE FROM rep_flags;
DELETE FROM rep_personal_setup;

-- ── 4. Gamification + billing ───────────────────────────────────────────────
DELETE FROM user_achievements;
DELETE FROM xp_events;
DELETE FROM user_gamification;
DELETE FROM subscriptions;

-- ── 5. Invitations (user/org mixed — nuking all invite rows) ────────────────
DELETE FROM team_invitations;
DELETE FROM team_invite_links;

-- ── 6. Courses created_by → avoid orphan FK ───────────────────────────────────
UPDATE hatch_courses SET created_by = NULL WHERE created_by IS NOT NULL;

-- ── 7. Leads + cascaded enrichment (snapshots, reports, emotion, personality) ─
DELETE FROM leads;

-- ── 8. Audit trail rows that reference profiles ─────────────────────────────
-- ORM expects actor_profile_id / target_profile_id. Use legacy snippet if needed.
DELETE FROM audit_logs;

-- ── 9. Application profiles ─────────────────────────────────────────────────
DELETE FROM profiles;

-- ── 10. Supabase Auth (FK: refresh_tokens.session_id → sessions) ───────────
DELETE FROM auth.refresh_tokens;

DELETE FROM auth.sessions;

DELETE FROM auth.identities;
DELETE FROM auth.users;

COMMIT;

-- Optional post-check:
-- SELECT COUNT(*) FROM public.profiles;
-- SELECT COUNT(*) FROM auth.users;
