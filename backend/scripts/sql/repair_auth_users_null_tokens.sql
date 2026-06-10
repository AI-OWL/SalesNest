-- =============================================================================
-- Repair Supabase login: "Database error querying schema"
-- =============================================================================
-- Symptom: signInWithPassword fails after users were inserted into auth.users
-- via raw SQL without token columns → NULL breaks GoTrue (scan into string).
-- Fix: set empty strings for the four token fields.
--
-- Run in Supabase SQL Editor. Scope: only rows that still have NULLs (safe).
-- Ref: https://github.com/supabase/auth/issues/1940
-- =============================================================================

UPDATE auth.users SET
  confirmation_token     = COALESCE(confirmation_token, ''),
  email_change           = COALESCE(email_change, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  recovery_token         = COALESCE(recovery_token, '')
WHERE confirmation_token IS NULL
   OR email_change IS NULL
   OR email_change_token_new IS NULL
   OR recovery_token IS NULL;
