-- =============================================================================
-- DBA: UPDATE one user (public.profiles + optional auth.users)
-- =============================================================================
-- Set target id and fields in DECLARE below. Leaves unrelated columns untouched.
--
-- Profiles.id equals auth.users.id in Supabase-style deployments.
-- To clear organization_id explicitly, run a manual UPDATE outside this script.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

DO $$
DECLARE
  target uuid := '00000000-0000-0000-0000-000000000000'::uuid;  -- <<< PROFILE / AUTH USER ID

  -- Profile fields (set NULL to skip changing that attribute)
  new_email            text := NULL;        -- also mirrored to auth.users.email when not null
  new_full_name        text := NULL;
  new_role             text := NULL;
  new_org_id           uuid := NULL;
  new_onboarding_done  boolean := NULL;
  clear_onboarding_payload boolean := FALSE; -- when TRUE: set onboarding_data + path NULL

  -- Auth-only (leave NULL to skip)
  new_password_plain   text := NULL;        -- when not null: sets encrypted_password
BEGIN
  IF target = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Set target to the profiles.id / auth.users.id to update.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target) THEN
    RAISE EXCEPTION 'No public.profiles row for id=%', target;
  END IF;

  UPDATE public.profiles p
  SET
    email = COALESCE(new_email, p.email),
    full_name = COALESCE(new_full_name, p.full_name),
    role = COALESCE(new_role, p.role),
    organization_id = COALESCE(new_org_id, p.organization_id),
    onboarding_completed = COALESCE(new_onboarding_done, p.onboarding_completed),
    onboarding_path = CASE WHEN clear_onboarding_payload THEN NULL ELSE p.onboarding_path END,
    onboarding_data = CASE WHEN clear_onboarding_payload THEN NULL ELSE p.onboarding_data END,
    account_type = CASE WHEN clear_onboarding_payload THEN NULL ELSE p.account_type END,
    updated_at = now()
  WHERE p.id = target;

  IF new_email IS NOT NULL OR new_full_name IS NOT NULL OR new_password_plain IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = target) THEN
      UPDATE auth.users u
      SET
        email = COALESCE(new_email, u.email),
        raw_user_meta_data = CASE
          WHEN new_full_name IS NULL THEN u.raw_user_meta_data
          ELSE COALESCE(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', new_full_name)
        END,
        encrypted_password = CASE
          WHEN new_password_plain IS NULL THEN u.encrypted_password
          ELSE crypt(new_password_plain, gen_salt('bf'))
        END,
        updated_at = now()
      WHERE u.id = target;

      UPDATE auth.identities i
      SET
        identity_data = jsonb_build_object('sub', target::text, 'email', COALESCE(new_email, (SELECT email FROM auth.users WHERE id = target))),
        updated_at = now()
      WHERE i.user_id = target AND i.provider = 'email';
    ELSE
      RAISE NOTICE 'No auth.users row for id=% — skipped auth updates.', target;
    END IF;
  END IF;

  RAISE NOTICE 'Updated profile/auth for id=%', target;
END $$;

COMMIT;
