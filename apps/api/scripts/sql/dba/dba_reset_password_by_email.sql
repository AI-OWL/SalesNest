-- =============================================================================
-- DBA: Reset password by email (Supabase auth.users)
-- =============================================================================
-- Sets a new password, confirms email, clears ban, and clears must_change_password
-- so the user can sign in at /auth/login without getting stuck on required-password-change.
--
-- Run in Supabase Dashboard → SQL Editor (or psql as postgres).
-- Requires: extension pgcrypto.
--
-- Example (Coughlin Kia admin):
--   Email:    calebbrown@coughlincars.com
--   Password: SnKia-Coughlin2026!xR7m  (change v_password below before running)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_email     text := 'calebbrown@coughlincars.com';
  v_password  text := 'SnKia-Coughlin2026!xR7m';

  v_user_id   uuid;
  v_encrypted text;
  v_meta      jsonb;
  v_od        jsonb;
BEGIN
  IF trim(v_email) = '' OR trim(v_password) = '' THEN
    RAISE EXCEPTION 'Set v_email and v_password before running.';
  END IF;

  IF length(v_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters.';
  END IF;

  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = lower(trim(v_email))
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No auth.users row found for %', v_email;
  END IF;

  v_encrypted := crypt(v_password, gen_salt('bf'));

  UPDATE auth.users SET
    encrypted_password = v_encrypted,
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    banned_until       = NULL,
    recovery_token     = '',
    raw_user_meta_data = (
      COALESCE(raw_user_meta_data, '{}'::jsonb)
      - 'must_change_password'
    ) || jsonb_build_object('must_change_password', false),
    updated_at         = now()
  WHERE id = v_user_id;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    SELECT COALESCE(onboarding_data, '{}'::jsonb) INTO v_od
    FROM public.profiles
    WHERE id = v_user_id;

    v_od := v_od - 'must_change_password';

    UPDATE public.profiles SET
      onboarding_data = CASE WHEN v_od = '{}'::jsonb THEN NULL ELSE v_od END,
      updated_at      = now()
    WHERE id = v_user_id;
  END IF;

  RAISE NOTICE '=== Password reset complete ===';
  RAISE NOTICE 'Email:    %', lower(trim(v_email));
  RAISE NOTICE 'User ID:  %', v_user_id;
  RAISE NOTICE 'Password: % (share securely; user should change after sign-in)', v_password;
  RAISE NOTICE 'Ban:      cleared (banned_until = NULL)';
  RAISE NOTICE 'Flags:    must_change_password cleared in auth + profile';
  RAISE NOTICE 'Sign in:  /auth/login';
END $$;

-- Verify (optional):
-- SELECT id, email, banned_until, email_confirmed_at,
--        raw_user_meta_data->>'must_change_password' AS meta_must_change
-- FROM auth.users
-- WHERE lower(email) = lower('calebbrown@coughlincars.com');
