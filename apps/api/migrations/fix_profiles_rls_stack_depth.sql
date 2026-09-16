-- Fix Postgres 54001 (stack depth limit exceeded) on public.profiles.
--
-- Cause: profiles RLS policy called public.current_organization_id(), which
-- SELECTed public.profiles, which re-entered the same policy (infinite recursion).
--
-- Fix: resolve org id with SECURITY DEFINER so the lookup bypasses RLS.
-- Safe to re-run.

CREATE OR REPLACE FUNCTION public.current_organization_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  oid uuid;
BEGIN
  BEGIN
    oid := NULLIF(btrim(current_setting('app.current_org_id', true)), '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    oid := NULL;
  END;
  IF oid IS NOT NULL THEN
    RETURN oid;
  END IF;
  BEGIN
    SELECT p.organization_id INTO oid
    FROM public.profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;
  EXCEPTION WHEN undefined_function THEN
    RETURN NULL;
  WHEN undefined_table THEN
    RETURN NULL;
  END;
  RETURN oid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.current_organization_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_organization_id() TO anon;
GRANT EXECUTE ON FUNCTION public.current_organization_id() TO service_role;
