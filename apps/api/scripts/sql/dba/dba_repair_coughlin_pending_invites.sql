-- =============================================================================
-- DBA: Repair stuck pending team invites — Coughlin Kia (Caleb Brown admin)
-- =============================================================================
-- Problem: Reps signed in with emailed temp passwords but invitations stayed
-- "pending", so calebbrown@coughlincars.com cannot assign courses.
--
-- This script:
--   1. Resolves org from admin email calebbrown@coughlincars.com
--   2. For each pending email invite, links the invitee profile (by email)
--   3. Marks invitation accepted + assigns profile to the org
--
-- Run in Supabase Dashboard → SQL Editor. Review output, then COMMIT.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_email   text := 'calebbrown@coughlincars.com';
  v_org_id        uuid;
  v_org_name      text;
  v_admin_id      uuid;
  inv             record;
  v_profile_id    uuid;
  v_profile_email text;
  v_repaired      integer := 0;
BEGIN
  SELECT p.id, p.organization_id, o.name
  INTO v_admin_id, v_org_id, v_org_name
  FROM public.profiles p
  LEFT JOIN public.organizations o ON o.id = p.organization_id
  WHERE lower(trim(coalesce(p.email, ''))) = lower(trim(v_admin_email))
  LIMIT 1;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Admin % has no organization_id on profiles', v_admin_email;
  END IF;

  RAISE NOTICE '=== Repair pending invites ===';
  RAISE NOTICE 'Admin: % (%)', v_admin_email, v_admin_id;
  RAISE NOTICE 'Org:   % (%)', coalesce(v_org_name, '(unnamed)'), v_org_id;

  FOR inv IN
    SELECT ti.id, ti.email, ti.role, ti.invite_token
    FROM public.team_invitations ti
    WHERE ti.organization_id = v_org_id
      AND ti.status = 'pending'
      AND ti.invite_type = 'email'
      AND ti.expires_at > now()
    ORDER BY ti.created_at
  LOOP
    v_profile_id := NULL;
    v_profile_email := lower(trim(inv.email));

    -- Match profiles.email
    SELECT p.id INTO v_profile_id
    FROM public.profiles p
    WHERE lower(trim(coalesce(p.email, ''))) = v_profile_email
    LIMIT 1;

    -- Match auth.users email (OAuth / invite provisioning)
    IF v_profile_id IS NULL THEN
      SELECT p.id INTO v_profile_id
      FROM public.profiles p
      INNER JOIN auth.users u ON u.id = p.id
      WHERE lower(trim(coalesce(u.email, ''))) = v_profile_email
      LIMIT 1;
    END IF;

    IF v_profile_id IS NULL THEN
      RAISE NOTICE 'SKIP (no login yet): %', inv.email;
      CONTINUE;
    END IF;

    -- Skip if profile belongs to a different real org (allow onboarding placeholder)
    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = v_profile_id
        AND p.organization_id IS NOT NULL
        AND p.organization_id <> v_org_id
        AND p.organization_id <> 'a0000000-0000-0000-0000-000000000001'::uuid
    ) THEN
      RAISE NOTICE 'SKIP (different org): % profile=%', inv.email, v_profile_id;
      CONTINUE;
    END IF;

    UPDATE public.team_invitations
    SET
      status = 'accepted',
      accepted_at = now(),
      accepted_by_id = v_profile_id
    WHERE id = inv.id;

    UPDATE public.profiles
    SET
      organization_id = v_org_id,
      role = CASE
        WHEN lower(coalesce(inv.role, 'salesrep')) IN ('admin', 'manager', 'owner') THEN 'admin'
        ELSE 'salesrep'
      END,
      account_type = coalesce(account_type, 'team'),
      onboarding_path = coalesce(onboarding_path, 'team'),
      email = coalesce(nullif(trim(email), ''), inv.email),
      updated_at = now()
    WHERE id = v_profile_id;

    v_repaired := v_repaired + 1;
    RAISE NOTICE 'FIXED: % → profile %', inv.email, v_profile_id;
  END LOOP;

  RAISE NOTICE '=== Done: % invitation(s) repaired ===', v_repaired;
END $$;

-- Verify: roster + invite status
SELECT
  p.full_name,
  coalesce(p.email, u.email) AS email,
  p.role,
  p.organization_id,
  ti.status AS invite_status
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id
LEFT JOIN public.team_invitations ti
  ON ti.organization_id = p.organization_id
 AND lower(trim(ti.email)) = lower(trim(coalesce(p.email, u.email, '')))
WHERE p.organization_id = (
  SELECT organization_id
  FROM public.profiles
  WHERE lower(trim(coalesce(email, ''))) = lower('calebbrown@coughlincars.com')
  LIMIT 1
)
ORDER BY p.role DESC, p.full_name;

-- COMMIT;   -- uncomment after reviewing NOTICE output and SELECT results
-- ROLLBACK; -- use instead of COMMIT to discard
