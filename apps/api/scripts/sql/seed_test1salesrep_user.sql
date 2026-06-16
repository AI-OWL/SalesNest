-- =============================================================================
-- Seed test sales rep: salesrep1@dev.local / TestSalesRep1!
-- =============================================================================
-- Run in Supabase Dashboard → SQL Editor (or psql as superuser).
--
-- Creates a salesrep that can sign in with email/password — no admin invite flow.
-- Links the rep to "Dev Workspace" (same org as dev@localhost admin when present).
--
-- IMPORTANT:
--   Do NOT use an email starting with "test" — the app promotes those to admin.
--   In local dev (`make dev`), sign in with this email to get the salesrep UI at /home.
--
-- Login:
--   Email:    salesrep1@dev.local
--   Password: TestSalesRep1!
--
-- Safe to re-run (upserts auth, profile, org, optional accepted invite).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  -- Fixed IDs (stable across re-runs; matches local dev-salesrep-token user)
  v_rep_id      uuid := '00000000-0000-0000-0000-000000000003';
  v_admin_id    uuid := '00000000-0000-0000-0000-000000000001';
  v_org_id      uuid := '00000000-0000-0000-0000-000000000002';

  v_email       text := 'salesrep1@dev.local';
  v_password    text := 'TestSalesRep1!';
  v_full_name   text := 'Sales Rep One';
  v_encrypted   text;
  v_existing    uuid;
BEGIN
  v_encrypted := crypt(v_password, gen_salt('bf'));

  -- Ensure Dev Workspace org exists (shared with local dev admin)
  INSERT INTO public.organizations (
    id, name, industry, hatch_enabled, created_at, updated_at
  )
  VALUES (
    v_org_id, 'Dev Workspace', 'software', true, now(), now()
  )
  ON CONFLICT (id) DO NOTHING;

  -- If Dev Workspace id differs in your DB, fall back to any org named Dev Workspace
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org_id) THEN
    SELECT id INTO v_org_id
    FROM public.organizations
    WHERE lower(trim(name)) = 'dev workspace'
    ORDER BY created_at
    LIMIT 1;
  END IF;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'No organization found. Create an org first or run ensure_dev_local_user.py';
  END IF;

  -- auth.users + auth.identities
  SELECT id INTO v_existing FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;

  IF v_existing IS NOT NULL THEN
    v_rep_id := v_existing;
    RAISE NOTICE 'auth.users already has % — repairing tokens/identity (id=%)', v_email, v_rep_id;

    UPDATE auth.users SET
      encrypted_password     = v_encrypted,
      email_confirmed_at     = COALESCE(email_confirmed_at, now()),
      confirmation_token     = COALESCE(confirmation_token, ''),
      email_change           = COALESCE(email_change, ''),
      email_change_token_new = COALESCE(email_change_token_new, ''),
      recovery_token         = COALESCE(recovery_token, '')
    WHERE id = v_rep_id;

    IF NOT EXISTS (
      SELECT 1 FROM auth.identities WHERE user_id = v_rep_id AND provider = 'email'
    ) THEN
      INSERT INTO auth.identities (
        id, user_id, identity_data, provider, provider_id,
        last_sign_in_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        v_rep_id,
        jsonb_build_object('sub', v_rep_id::text, 'email', v_email),
        'email',
        v_rep_id::text,
        now(), now(), now()
      );
    END IF;
  ELSE
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    )
    VALUES (
      v_rep_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_email,
      v_encrypted,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_full_name),
      now(), now(),
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_rep_id,
      jsonb_build_object('sub', v_rep_id::text, 'email', v_email),
      'email',
      v_rep_id::text,
      now(), now(), now()
    );
  END IF;

  -- SalesNest profile (salesrep — skips admin onboarding / invite)
  INSERT INTO public.profiles (
    id, email, full_name, role, organization_id,
    onboarding_completed, account_type, created_at, updated_at
  )
  VALUES (
    v_rep_id,
    v_email,
    v_full_name,
    'salesrep',
    v_org_id,
    true,
    'company',
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                = EXCLUDED.email,
    full_name            = EXCLUDED.full_name,
    role                 = 'salesrep',
    organization_id      = EXCLUDED.organization_id,
    onboarding_completed = true,
    account_type         = 'company',
    updated_at           = now();

  -- Optional: accepted invite marker (leaderboard / team roster)
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_admin_id) THEN
    INSERT INTO public.team_invitations (
      id,
      organization_id,
      invited_by_id,
      accepted_by_id,
      email,
      role,
      status,
      invite_token,
      invite_type,
      hatch_required,
      created_at,
      accepted_at,
      expires_at
    )
    VALUES (
      gen_random_uuid(),
      v_org_id,
      v_admin_id,
      v_rep_id,
      v_email,
      'salesrep',
      'accepted',
      'seed-salesrep1-dev-local',
      'email',
      false,
      now(),
      now(),
      now() + interval '365 days'
    )
    ON CONFLICT (invite_token) DO UPDATE SET
      status          = 'accepted',
      accepted_by_id  = EXCLUDED.accepted_by_id,
      accepted_at     = now(),
      organization_id = EXCLUDED.organization_id;
  END IF;

  RAISE NOTICE 'Ready — sign in as % / % (user_id=%, org_id=%)',
    v_email, v_password, v_rep_id, v_org_id;
END $$;
