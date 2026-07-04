-- =============================================================================
-- DBA: Coughlin Kia workspace admin (kia-coughlincars)
-- =============================================================================
-- Creates:
--   1. auth.users + auth.identities  (email/password login)
--   2. public.profiles  (role = admin, placeholder org until team onboarding completes)
--   3. Optional onboarding draft seed (org name, team size, website)
--
-- Onboarding flow note:
--   complete_team() creates the REAL organization when the admin finishes
--   /onboarding/team. Do NOT pre-create kia-coughlincars and link the profile
--   to it — that orphans the org and breaks CRM reassignment (only placeholder
--   org a0000000-… is moved on completion).
--
-- Run in Supabase Dashboard → SQL Editor (or psql as postgres).
-- Requires: extension pgcrypto.
--
-- Login credentials (change password after first sign-in):
--   Email:    calebbrown@coughlincars.com
--   Password: SnKia-Coughlin2026!xR7m
--
-- Safe to re-run for the same email: updates password, syncs profile + draft seed.
-- Does NOT reset organization_id if onboarding_completed is already true.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_email                  text := 'calebbrown@coughlincars.com';
  v_password               text := 'SnKia-Coughlin2026!xR7m';
  v_full_name              text := 'Caleb Brown';
  v_intended_org_name      text := 'Coughlin Kia Pataskala';
  v_intended_industry      text := 'Automotive Sales';
  v_intended_team_size     integer := 15;
  v_onboarding_completed   boolean := false;
  v_placeholder_org_id     uuid := 'a0000000-0000-0000-0000-000000000001'::uuid;

  v_user_id                uuid := gen_random_uuid();
  v_encrypted              text := crypt(v_password, gen_salt('bf'));
  v_existing_auth_id       uuid;
  v_onboarding_seed        jsonb;
BEGIN
  IF trim(v_email) = '' OR trim(v_password) = '' OR trim(v_full_name) = '' THEN
    RAISE EXCEPTION 'Set v_email, v_password, and v_full_name before running.';
  END IF;

  INSERT INTO public.organizations (
    id,
    name,
    industry,
    hatch_enabled,
    team_comparison_enabled,
    created_at,
    updated_at
  )
  VALUES (
    v_placeholder_org_id,
    'Onboarding Placeholder',
    NULL,
    false,
    true,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT id INTO v_existing_auth_id
  FROM auth.users
  WHERE lower(email) = lower(trim(v_email))
  LIMIT 1;

  IF v_existing_auth_id IS NOT NULL THEN
    v_user_id := v_existing_auth_id;
    RAISE NOTICE 'auth.users already has % — syncing (id=%)', v_email, v_user_id;

    UPDATE auth.users SET
      encrypted_password = v_encrypted,
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      confirmation_token = COALESCE(confirmation_token, ''),
      email_change = COALESCE(email_change, ''),
      email_change_token_new = COALESCE(email_change_token_new, ''),
      recovery_token = COALESCE(recovery_token, ''),
      raw_app_meta_data =
        COALESCE(raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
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
        jsonb_build_object('sub', v_user_id::text, 'email', lower(trim(v_email))),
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
      lower(trim(v_email)),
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
      jsonb_build_object('sub', v_user_id::text, 'email', lower(trim(v_email))),
      'email',
      v_user_id::text,
      now(),
      now(),
      now()
    );
  END IF;

  v_onboarding_seed := jsonb_build_object(
    'team_onboarding_draft', jsonb_build_object(
      'company_identity', jsonb_build_object(
        'organization_name', v_intended_org_name,
        'industry_subvertical', v_intended_industry,
        'onboarding_team_size', v_intended_team_size::text,
        'company_website', 'https://www.coughlinkiapataskala.com'
      ),
      'updated_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )
  );

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    organization_id,
    account_type,
    onboarding_path,
    onboarding_completed,
    onboarding_data,
    hatch_required,
    created_at,
    updated_at
  )
  VALUES (
    v_user_id,
    lower(trim(v_email)),
    v_full_name,
    'admin',
    v_placeholder_org_id,
    NULL,
    NULL,
    v_onboarding_completed,
    v_onboarding_seed,
    false,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                 = EXCLUDED.email,
    full_name             = EXCLUDED.full_name,
    role                  = 'admin',
    organization_id       = CASE
                              WHEN profiles.onboarding_completed THEN profiles.organization_id
                              ELSE v_placeholder_org_id
                            END,
    account_type          = CASE
                              WHEN profiles.onboarding_completed THEN profiles.account_type
                              ELSE NULL
                            END,
    onboarding_path       = CASE
                              WHEN profiles.onboarding_completed THEN profiles.onboarding_path
                              ELSE NULL
                            END,
    onboarding_completed  = CASE
                              WHEN profiles.onboarding_completed THEN profiles.onboarding_completed
                              ELSE EXCLUDED.onboarding_completed
                            END,
    onboarding_data       = CASE
                              WHEN profiles.onboarding_completed THEN profiles.onboarding_data
                              ELSE COALESCE(profiles.onboarding_data, '{}'::jsonb) || v_onboarding_seed
                            END,
    updated_at            = now();

  RAISE NOTICE '=== Coughlin Kia admin ready ===';
  RAISE NOTICE 'Email:    %', lower(trim(v_email));
  RAISE NOTICE 'Password: %', v_password;
  RAISE NOTICE 'User ID:  %', v_user_id;
  RAISE NOTICE 'Org:      placeholder % until /onboarding/team completes', v_placeholder_org_id;
  RAISE NOTICE 'Target workspace name (enter in onboarding): %', v_intended_org_name;
  RAISE NOTICE 'Target team size (enter in onboarding): %', v_intended_team_size;
  RAISE NOTICE 'Sign in at /auth/login → /onboarding/team';
END $$;
