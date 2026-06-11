-- Same indexes as 001_training_sessions_list_indexes.sql but WITHOUT CONCURRENTLY.
-- Use this when your client always runs SQL inside a transaction (e.g. Supabase SQL Editor
-- with multi-statement scripts, or when CONCURRENTLY still errors with 25001).
--
-- Tradeoff: builds hold a stronger lock on training_sessions for a short time (often seconds).
-- Prefer CONCURRENTLY via psql (001) on large/busy production tables when possible.
--
-- Safe to run as a single script in Supabase SQL Editor.

CREATE INDEX IF NOT EXISTS ix_training_sessions_user_id_started_at
  ON public.training_sessions (user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS ix_training_sessions_user_id_created_at
  ON public.training_sessions (user_id, created_at DESC);

ANALYZE public.training_sessions;
