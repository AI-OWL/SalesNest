-- =============================================================================
-- Seed test user: test@gmail.com / testpassword
-- =============================================================================
-- Run in the Supabase Dashboard → SQL Editor (or psql as a superuser).
-- Requires: extension pgcrypto (Supabase enables this on hosted projects).
--
-- This inserts into auth.users + auth.identities (required for email sign-in)
-- and upserts public.profiles for SalesNest (admin, onboarding not completed).
--
-- IMPORTANT: auth.users token columns must be '' (not NULL) or Supabase returns
-- "Database error querying schema" / confirmation_token scan errors on login.
-- See: https://github.com/supabase/auth/issues/1940
--
-- If the user already exists, the script repairs NULL tokens, ensures identity,
-- and upserts profiles (safe to re-run).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_user_id   uuid := gen_random_uuid();
  v_email     text := 'test@gmail.com';
  v_password  text := 'testpassword';
  v_encrypted text := crypt(v_password, gen_salt('bf'));
  v_existing  uuid;
BEGIN
  SELECT id INTO v_existing FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;

  IF v_existing IS NOT NULL THEN
    v_user_id := v_existing;
    RAISE NOTICE 'auth.users already has % — ensuring identity + profile (id=%)', v_email, v_user_id;

    UPDATE auth.users SET
      confirmation_token     = COALESCE(confirmation_token, ''),
      email_change           = COALESCE(email_change, ''),
      email_change_token_new = COALESCE(email_change_token_new, ''),
      recovery_token         = COALESCE(recovery_token, '')
    WHERE id = v_user_id
      AND (
        confirmation_token IS NULL
        OR email_change IS NULL
        OR email_change_token_new IS NULL
        OR recovery_token IS NULL
      );

    IF NOT EXISTS (
      SELECT 1 FROM auth.identities WHERE user_id = v_user_id AND provider = 'email'
    ) THEN
      INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      )
      VALUES (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email),
        'email',
        v_user_id::text,
        now(),
        now(),
        now()
      );
    END IF;
  ELSE
    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    VALUES (
      v_user_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_email,
      v_encrypted,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Test User"}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email),
      'email',
      v_user_id::text,
      now(),
      now(),
      now()
    );
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    onboarding_completed,
    organization_id,
    created_at,
    updated_at
  )
  VALUES (
    v_user_id,
    v_email,
    'Test User',
    'admin',
    false,
    NULL,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                = EXCLUDED.email,
    full_name            = EXCLUDED.full_name,
    role                 = EXCLUDED.role,
    onboarding_completed = false,
    updated_at           = now();

  RAISE NOTICE 'Ready: sign in as % (password: %), user_id=%', v_email, v_password, v_user_id;
END $$;
