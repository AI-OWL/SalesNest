-- =============================================================================
-- DBA: Unban / unlock Coughlin Kia admin (kia-coughlincars)
-- =============================================================================
-- Purpose:
--   Clears the Supabase Auth ban on a user so they can sign in again.
--   The "User is banned" login error is raised by GoTrue when
--   auth.users.banned_until is set to a future timestamp (Dashboard →
--   Authentication → Users → "Ban user" sets this).
--
-- What it does:
--   1. Clears banned_until (removes the ban).
--   2. Ensures the email is confirmed so login is not blocked separately.
--
-- Run in Supabase Dashboard → SQL Editor (or psql as postgres).
-- Safe to re-run: no-ops once the user is already unbanned.
--
-- Target user:
--   Email: calebbrown@coughlincars.com
-- =============================================================================

DO $$
DECLARE
  v_email      text := 'calebbrown@coughlincars.com';
  v_user_id    uuid;
  v_banned     timestamptz;
BEGIN
  SELECT id, banned_until
    INTO v_user_id, v_banned
  FROM auth.users
  WHERE lower(email) = lower(trim(v_email))
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No auth.users row found for % — nothing to unban.', v_email;
  END IF;

  UPDATE auth.users SET
    banned_until       = NULL,
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    updated_at         = now()
  WHERE id = v_user_id;

  RAISE NOTICE '=== Coughlin Kia admin unbanned ===';
  RAISE NOTICE 'Email:            %', lower(trim(v_email));
  RAISE NOTICE 'User ID:          %', v_user_id;
  RAISE NOTICE 'Previous ban:     %', COALESCE(v_banned::text, '(none)');
  RAISE NOTICE 'banned_until now: NULL (user can sign in)';
END $$;

-- Verify (optional):
-- SELECT id, email, banned_until, email_confirmed_at
-- FROM auth.users
-- WHERE lower(email) = lower('calebbrown@coughlincars.com');
