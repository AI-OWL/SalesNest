-- =============================================================================
-- DBA: DELETE ONE USER by profile / auth id (= auth.users.id)
-- =============================================================================
-- 1. Set :target below (UUID).
-- 2. Run in a transaction; ROLLBACK first to validate.
--
-- Legacy audit_logs: if DELETE fails on unknown column, use the commented block
-- that references actor_id instead of actor_profile_id.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  target uuid := '00000000-0000-0000-0000-000000000000'::uuid;  -- <<< CHANGE THIS
BEGIN
  IF target = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Set DECLARE target uuid to the user id you want to remove.';
  END IF;

  -- 1. Training sessions + dependents
  DELETE FROM hatch_call_attempts hca
  WHERE hca.training_session_id IN (SELECT id FROM training_sessions WHERE user_id = target);

  DELETE FROM manager_feedbacks WHERE rep_id = target OR manager_id = target;
  DELETE FROM ai_analyses WHERE rep_id = target;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'session_feedback') THEN
    DELETE FROM session_feedback WHERE user_id = target OR session_id IN (SELECT id FROM training_sessions WHERE user_id = target);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'session_report_cards') THEN
    DELETE FROM session_report_cards WHERE user_id = target OR session_id IN (SELECT id FROM training_sessions WHERE user_id = target);
  END IF;
  DELETE FROM session_scores WHERE session_id IN (SELECT id FROM training_sessions WHERE user_id = target);
  DELETE FROM session_transcripts WHERE session_id IN (SELECT id FROM training_sessions WHERE user_id = target);
  DELETE FROM training_sessions WHERE user_id = target;

  DELETE FROM skill_scores WHERE rep_id = target;

  -- 2. Analytics (per user), if schema exists
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'analytics') THEN
    DELETE FROM analytics.quiz_answer_analysis qa
    USING analytics.learning_sessions ls
    WHERE qa.session_id = ls.id AND ls.user_id = target;

    DELETE FROM analytics.block_engagement be
    USING analytics.learning_sessions ls
    WHERE be.session_id = ls.id AND ls.user_id = target;

    DELETE FROM analytics.learning_events e
    WHERE e.user_id = target OR e.session_id IN (SELECT id FROM analytics.learning_sessions WHERE user_id = target);

    DELETE FROM analytics.learning_sessions WHERE user_id = target;
  END IF;

  -- 3. Hatch / jobs / flags
  DELETE FROM hatch_module_generation_jobs WHERE initiated_by_id = target;
  DELETE FROM hatch_placement_attempts WHERE user_id = target;
  DELETE FROM rep_flags WHERE rep_id = target OR admin_id = target;
  DELETE FROM rep_personal_setup WHERE profile_id = target;

  DELETE FROM hatch_enrollments WHERE user_id = target;

  -- 4. Gamification + billing
  DELETE FROM user_achievements WHERE user_id = target;
  DELETE FROM xp_events WHERE user_id = target;
  DELETE FROM user_gamification WHERE user_id = target;
  DELETE FROM subscriptions WHERE user_id = target;

  -- 5. Invitations (keep rows; clear FK pointers that would block deletes)
  UPDATE team_invitations SET accepted_by_id = NULL WHERE accepted_by_id = target;
  DELETE FROM team_invitations WHERE invited_by_id = target;
  UPDATE team_invite_links SET created_by_id = NULL WHERE created_by_id = target;

  UPDATE hatch_courses SET created_by = NULL WHERE created_by = target;

  -- 6. Leads (cascades social_profile_snapshots, scouting_reports, personality_profiles, emotion_profiles)
  DELETE FROM leads WHERE user_id = target;

  -- 7. Audit logs (adjust columns if legacy)
  DELETE FROM audit_logs WHERE actor_profile_id = target OR target_profile_id = target;

  DELETE FROM profiles WHERE id = target;

  -- 8. Auth (same id)
  DELETE FROM auth.refresh_tokens rt
  USING auth.sessions se
  WHERE rt.session_id = se.id AND se.user_id = target;

  DELETE FROM auth.sessions WHERE user_id = target;

  -- Optional (Supabase): uncomment if table exists
  -- DELETE FROM auth.mfa_factors WHERE user_id = target;

  DELETE FROM auth.identities WHERE user_id = target;
  DELETE FROM auth.users WHERE id = target;
END $$;

COMMIT;
