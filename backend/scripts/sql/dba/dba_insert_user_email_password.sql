-- =============================================================================
-- DBA: INSERT email/password user (Supabase-compatible)
-- =============================================================================
-- STEP 1: Run this ENTIRE file once (creates function + pgcrypto).
-- STEP 2: Run ONLY the SELECT at the bottom (edit email/password there).
--
-- Do NOT run DECLARE lines alone — Supabase splits on ";" and will error.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.dba_seed_email_user(
  p_email text,
  p_password text,
  p_full_name text DEFAULT 'Example User',
  p_role text DEFAULT 'salesrep',
  p_org_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET row_security TO off
SET search_path TO public, auth, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_encrypted text;
  v_existing uuid;
  v_role    text;
BEGIN
  -- RLS on public.profiles is disabled for this function via SET row_security TO off above.
  IF p_email IS NULL OR trim(p_email) = '' THEN
    RAISE EXCEPTION 'p_email is required';
  END IF;
  IF p_password IS NULL OR length(p_password) < 8 THEN
    RAISE EXCEPTION 'p_password must be at least 8 characters';
  END IF;

  -- Accept any casing (e.g. Owner, SALESREP); store lowercase to match profiles conventions.
  v_role := lower(trim(coalesce(p_role, 'salesrep')));
  IF v_role = '' THEN
    v_role := 'salesrep';
  END IF;
  IF v_role NOT IN ('owner', 'admin', 'manager', 'salesrep') THEN
    RAISE EXCEPTION 'p_role must be owner, admin, manager, or salesrep (got %)', p_role;
  END IF;

  v_encrypted := crypt(p_password, gen_salt('bf'));
  SELECT id INTO v_existing FROM auth.users WHERE lower(email) = lower(trim(p_email)) LIMIT 1;

  IF v_existing IS NOT NULL THEN
    v_user_id := v_existing;
    RAISE NOTICE 'auth.users already has % — syncing identity + profile (id=%)', p_email, v_user_id;

    UPDATE auth.users SET
      encrypted_password = v_encrypted,
      confirmation_token = COALESCE(confirmation_token, ''),
      email_change = COALESCE(email_change, ''),
      email_change_token_new = COALESCE(email_change_token_new, ''),
      recovery_token = COALESCE(recovery_token, ''),
      raw_user_meta_data =
        COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', p_full_name),
      updated_at = now()
    WHERE id = v_user_id;

    IF NOT EXISTS (
      SELECT 1 FROM auth.identities WHERE user_id = v_user_id AND provider = 'email'
    ) THEN
      INSERT INTO auth.identities (
        id, user_id, identity_data, provider, provider_id,
        last_sign_in_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', trim(p_email)),
        'email',
        v_user_id::text,
        now(), now(), now()
      );
    END IF;
  ELSE
    v_user_id := gen_random_uuid();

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
      recovery_token,
      is_sso_user
    )
    VALUES (
      v_user_id,
      '00000000-0000-0000-0000-000000000000'::uuid,
      'authenticated',
      'authenticated',
      trim(p_email),
      v_encrypted,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', p_full_name),
      now(),
      now(),
      '',
      '',
      '',
      '',
      false
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', trim(p_email)),
      'email',
      v_user_id::text,
      now(), now(), now()
    );
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, role, onboarding_completed, organization_id, created_at, updated_at
  )
  VALUES (
    v_user_id, trim(p_email), p_full_name, v_role, false, p_org_id, now(), now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email           = EXCLUDED.email,
    full_name       = EXCLUDED.full_name,
    role            = EXCLUDED.role,
    organization_id = COALESCE(EXCLUDED.organization_id, profiles.organization_id),
    updated_at      = now();

  RAISE NOTICE 'dba_seed_email_user ok: email=%, user_id=% (check auth.users + public.profiles)',
    trim(p_email), v_user_id;

  RETURN v_user_id;
END;
$$;

-- =============================================================================
-- STEP 2: Edit the arguments below, then run ONLY this SELECT (one query).
-- =============================================================================
SELECT public.dba_seed_email_user(
  'test4user@gmail.com',           -- email
  'ChangeMeImmediately!1',         -- password (min 8 chars)
  'Test User',                     -- full_name
  'salesrep',                      -- role: owner | admin | manager | salesrep (any casing, e.g. Owner)
  NULL::uuid                       -- organization_id (optional)
) AS user_id;
