-- =============================================================================
-- DBA: INSERT sales rep (Supabase-compatible)
-- =============================================================================
-- Creates:
--   1. auth.users + auth.identities  (email/password login)
--   2. public.profiles  (role = salesrep, linked to an existing organization)
--   3. Optional accepted team_invitations row (mirrors invite-accept flow)
--   4. Optional user_gamification seed (XP for leaderboard testing)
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
  v_email                  text := 'rep.test@coughlincars.com';
  v_password               text := 'SnRep-Test2026!xK9p';
  v_full_name              text := 'Test Sales Rep';
  -- Link rep to org by id OR name OR admin email (pick one lookup strategy):
  v_org_id                 uuid := NULL::uuid;          -- e.g. paste org UUID
  v_org_name               text := 'Coughlin Kia Pataskala';  -- used when v_org_id is NULL
  v_admin_email            text := 'calebbrown@coughlincars.com'; -- fallback org lookup
  v_onboarding_completed   boolean := true;             -- true → skip onboarding wizard
  v_seed_gamification      boolean := true;             -- seed XP for leaderboard tests
  v_seed_xp                integer := 250;
  v_create_invitation      boolean := true;             -- accepted team_invitations row
  -- ───────────────────────────────────────────────────────────────────────────

  v_user_id                uuid := gen_random_uuid();
  v_org_id_resolved        uuid;
  v_admin_id               uuid;
  v_encrypted              text := crypt(v_password, gen_salt('bf'));
  v_existing_auth_id       uuid;
  v_invite_token           text;
BEGIN
  IF trim(v_email) = '' OR trim(v_password) = '' OR trim(v_full_name) = '' THEN
    RAISE EXCEPTION 'Set v_email, v_password, and v_full_name before running.';
  END IF;

  -- Resolve organization
  IF v_org_id IS NOT NULL THEN
    SELECT id INTO v_org_id_resolved
    FROM public.organizations
    WHERE id = v_org_id
    LIMIT 1;
    IF v_org_id_resolved IS NULL THEN
      RAISE EXCEPTION 'Organization not found for id=%', v_org_id;
    END IF;
  ELSIF trim(coalesce(v_org_name, '')) <> '' THEN
    SELECT id INTO v_org_id_resolved
    FROM public.organizations
    WHERE lower(trim(name)) = lower(trim(v_org_name))
    ORDER BY created_at DESC
    LIMIT 1;
    IF v_org_id_resolved IS NULL THEN
      RAISE EXCEPTION 'Organization not found for name=%', v_org_name;
    END IF;
  ELSIF trim(coalesce(v_admin_email, '')) <> '' THEN
    SELECT p.organization_id, p.id
    INTO v_org_id_resolved, v_admin_id
    FROM public.profiles p
    WHERE lower(trim(p.email)) = lower(trim(v_admin_email))
      AND lower(trim(p.role)) = 'admin'
      AND p.organization_id IS NOT NULL
    ORDER BY p.updated_at DESC
    LIMIT 1;
    IF v_org_id_resolved IS NULL THEN
      RAISE EXCEPTION 'No admin profile with organization found for email=%', v_admin_email;
    END IF;
  ELSE
    RAISE EXCEPTION 'Set v_org_id, v_org_name, or v_admin_email to link the rep to a workspace.';
  END IF;

  -- Admin who "invited" the rep (for team_invitations.invited_by_id)
  IF v_admin_id IS NULL THEN
    SELECT p.id INTO v_admin_id
    FROM public.profiles p
    WHERE p.organization_id = v_org_id_resolved
      AND lower(trim(p.role)) = 'admin'
    ORDER BY p.created_at ASC
    LIMIT 1;
  END IF;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'No admin profile found in org=% — create the admin first.', v_org_id_resolved;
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
    'salesrep',
    v_org_id_resolved,
    'team',
    'team',
    v_onboarding_completed,
    false,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email                 = EXCLUDED.email,
    full_name             = EXCLUDED.full_name,
    role                  = 'salesrep',
    organization_id       = EXCLUDED.organization_id,
    account_type          = 'team',
    onboarding_path       = 'team',
    onboarding_completed  = EXCLUDED.onboarding_completed,
    updated_at            = now();

  IF v_create_invitation THEN
    v_invite_token := encode(gen_random_bytes(24), 'hex');

    INSERT INTO public.team_invitations (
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
      v_org_id_resolved,
      v_admin_id,
      v_user_id,
      lower(trim(v_email)),
      'salesrep',
      'accepted',
      v_invite_token,
      'email',
      false,
      now(),
      now(),
      now() + interval '30 days'
    )
    ON CONFLICT (invite_token) DO NOTHING;

    -- If an invite already exists for this email+org, mark it accepted.
    UPDATE public.team_invitations
    SET
      status = 'accepted',
      accepted_by_id = v_user_id,
      accepted_at = COALESCE(accepted_at, now()),
      role = 'salesrep'
    WHERE organization_id = v_org_id_resolved
      AND lower(trim(email)) = lower(trim(v_email))
      AND status <> 'accepted';
  END IF;

  IF v_seed_gamification THEN
    INSERT INTO public.user_gamification (
      user_id,
      xp_total,
      level,
      xp_in_level,
      xp_to_next,
      streak_current,
      streak_longest,
      created_at,
      updated_at
    )
    VALUES (
      v_user_id,
      GREATEST(v_seed_xp, 0),
      1,
      GREATEST(v_seed_xp, 0) % 100,
      100,
      3,
      3,
      now(),
      now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      xp_total = GREATEST(EXCLUDED.xp_total, user_gamification.xp_total),
      streak_current = GREATEST(EXCLUDED.streak_current, user_gamification.streak_current),
      updated_at = now();
  END IF;

  RAISE NOTICE '=== Sales rep ready ===';
  RAISE NOTICE 'Email:    %', lower(trim(v_email));
  RAISE NOTICE 'Password: %', v_password;
  RAISE NOTICE 'User ID:  %', v_user_id;
  RAISE NOTICE 'Org ID:   %', v_org_id_resolved;
  RAISE NOTICE 'Sign in at /auth/login → sales rep home';
END $$;
