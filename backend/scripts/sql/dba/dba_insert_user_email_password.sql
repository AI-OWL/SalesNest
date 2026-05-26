-- =============================================================================
-- DBA: INSERT email/password user (Supabase-compatible)
-- =============================================================================
-- Creates auth.users + auth.identities + public.profiles with the SAME id.
-- Based on scripts/sql/seed_test_gmail_user.sql — tune variables in DECLARE.
--
-- Token columns must be '' not NULL on many Supabase auth versions (see README).
-- profiles.role must satisfy profiles_role_check when that constraint exists
-- (typically: owner | admin | manager | salesrep).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_user_id   uuid := gen_random_uuid();  -- optional: substitute a fixed uuid literal
  v_email     text := 'rep@yourcompany.example';
  v_password  text := 'ChangeMeImmediately!1';
  v_full_name text := 'Example Rep';
  v_role      text := 'salesrep';
  v_org_id    uuid := NULL::uuid;
  v_encrypted text := crypt(v_password, gen_salt('bf'));
  v_existing  uuid;
BEGIN
  SELECT id INTO v_existing FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;

  IF v_existing IS NOT NULL THEN
    v_user_id := v_existing;
    RAISE NOTICE 'auth.users already has % — syncing identity + profile (id=%)', v_email, v_user_id;

    UPDATE auth.users SET
      encrypted_password = v_encrypted,
      confirmation_token = COALESCE(confirmation_token, ''),
      email_change = COALESCE(email_change, ''),
      email_change_token_new = COALESCE(email_change_token_new, ''),
      recovery_token = COALESCE(recovery_token, ''),
      raw_user_meta_data =
        COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_full_name),
      updated_at = now()
    WHERE id = v_user_id;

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
      '00000000-0000-0000-0000-000000000000'::uuid,
      'authenticated',
      'authenticated',
      v_email,
      v_encrypted,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_full_name),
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
    v_full_name,
    v_role,
    false,
    v_org_id,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                = EXCLUDED.email,
    full_name            = EXCLUDED.full_name,
    role                 = EXCLUDED.role,
    organization_id      = COALESCE(EXCLUDED.organization_id, profiles.organization_id),
    updated_at           = now();

  RAISE NOTICE 'User ready: email=%, password=(as set), id=%', v_email, v_user_id;
END $$;
