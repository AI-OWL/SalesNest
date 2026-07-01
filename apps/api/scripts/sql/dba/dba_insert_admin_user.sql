-- =============================================================================
-- DBA: INSERT workspace admin (Supabase-compatible)
-- =============================================================================
-- Creates:
--   1. public.organizations  (optional — new workspace for the admin)
--   2. auth.users + auth.identities  (email/password login)
--   3. public.profiles  (role = admin, linked to organization)
--
-- Run in Supabase Dashboard → SQL Editor (or psql as postgres).
-- Requires: extension pgcrypto.
--
-- Token columns on auth.users must be '' not NULL (Supabase login bug otherwise).
-- profiles.role must satisfy profiles_role_check: admin | salesrep
--
-- Safe to re-run for the same email: updates password, syncs profile + org link.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  -- ── Tune these before running ─────────────────────────────────────────────
  v_email                  text := 'admin@yourcompany.example';
  v_password               text := 'ChangeMeImmediately!1';
  v_full_name              text := 'Workspace Admin';
  v_org_name               text := 'Your Company';
  v_org_industry           text := 'SaaS';          -- optional; NULL allowed
  v_create_new_org         boolean := true;         -- false → use v_existing_org_id
  v_existing_org_id        uuid := NULL::uuid;      -- required when v_create_new_org = false
  v_onboarding_completed   boolean := false;        -- true skips onboarding wizard
  v_hatch_enabled          boolean := true;         -- team workspace / Hatch features
  -- ───────────────────────────────────────────────────────────────────────────

  v_user_id                uuid := gen_random_uuid();
  v_org_id                 uuid;
  v_encrypted              text := crypt(v_password, gen_salt('bf'));
  v_existing_auth_id       uuid;
  v_existing_org           uuid;
BEGIN
  IF trim(v_email) = '' OR trim(v_password) = '' OR trim(v_full_name) = '' THEN
    RAISE EXCEPTION 'Set v_email, v_password, and v_full_name before running.';
  END IF;

  IF v_create_new_org THEN
    IF trim(v_org_name) = '' THEN
      RAISE EXCEPTION 'Set v_org_name when v_create_new_org is true.';
    END IF;
    v_org_id := gen_random_uuid();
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
      v_org_id,
      trim(v_org_name),
      NULLIF(trim(v_org_industry), ''),
      v_hatch_enabled,
      true,
      now(),
      now()
    );
    RAISE NOTICE 'Created organization: % (id=%)', v_org_name, v_org_id;
  ELSE
    IF v_existing_org_id IS NULL THEN
      RAISE EXCEPTION 'Set v_existing_org_id when v_create_new_org is false.';
    END IF;
    SELECT id INTO v_existing_org
    FROM public.organizations
    WHERE id = v_existing_org_id
    LIMIT 1;
    IF v_existing_org IS NULL THEN
      RAISE EXCEPTION 'Organization not found: %', v_existing_org_id;
    END IF;
    v_org_id := v_existing_org_id;
    RAISE NOTICE 'Using existing organization id=%', v_org_id;
  END IF;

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

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    organization_id,
    account_type,
    onboarding_path,
    onboarding_completed,
    hatch_required,
    created_at,
    updated_at
  )
  VALUES (
    v_user_id,
    lower(trim(v_email)),
    v_full_name,
    'admin',
    v_org_id,
    CASE WHEN v_onboarding_completed THEN 'team' ELSE NULL END,
    CASE WHEN v_onboarding_completed THEN 'team' ELSE NULL END,
    v_onboarding_completed,
    false,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                 = EXCLUDED.email,
    full_name             = EXCLUDED.full_name,
    role                  = 'admin',
    organization_id       = EXCLUDED.organization_id,
    account_type          = COALESCE(EXCLUDED.account_type, profiles.account_type),
    onboarding_path       = COALESCE(EXCLUDED.onboarding_path, profiles.onboarding_path),
    onboarding_completed  = EXCLUDED.onboarding_completed,
    updated_at            = now();

  RAISE NOTICE 'Admin ready: email=%, user_id=%, org_id=%', lower(trim(v_email)), v_user_id, v_org_id;
  RAISE NOTICE 'Sign in at /auth/login with the password you set in v_password.';
  IF NOT v_onboarding_completed THEN
    RAISE NOTICE 'onboarding_completed=false — user will be routed through onboarding after login.';
  END IF;
END $$;
