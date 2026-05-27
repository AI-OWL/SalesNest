# DBA scripts — users (`profiles` + `auth.users`)

These scripts are written for **PostgreSQL**, matching SalesNest backend models under `backend/app/models/`.

## Before you run anything

1. **Take a backup** (`pg_dump` or Supabase dashboard backup).
2. Run inside a **`BEGIN` … `COMMIT`** first as a dry-run, or **`ROLLBACK`** instead of commit.
3. **Supabase only:** use the SQL Editor with sufficient privilege, or `psql` as `postgres`. Do **not** run destructive scripts against production without approval.
4. **`audit_logs` column names:** the repo’s ORM uses `actor_profile_id` / `target_profile_id`. An older migration used `actor_id`. If your database still has `actor_id`, adjust the `DELETE` / `UPDATE` statements accordingly (search for `audit_logs` in each script).
5. **`analytics` schema:** if `analytics` was never created, those blocks no-op (`IF EXISTS` on the schema).
6. **`session_feedback` / `session_report_cards`:** created only if migrations `add_session_feedback_and_report_cards.sql` / `ensure_session_report_cards.sql` ran. Delete scripts skip these tables when they are absent.

## Identity model

- Application users are **`public.profiles`**, keyed by **`id` = `auth.users.id`** (standard Supabase pattern).
- Many child tables use **`ON DELETE CASCADE`** from `profiles`; several **do not** (notably `training_sessions`, `subscriptions`, `user_gamification`, `xp_events`, `user_achievements`, `leads`, `skill_scores`), so deletes must respect order or Postgres will reject the transaction.

## Script map

| File | Purpose |
|------|---------|
| `backend/scripts/sql/dba/dba_delete_all_users.sql` | Nuclear: remove **all** user-linked rows, all `profiles`, then auth. |
| `backend/scripts/sql/dba/dba_delete_specific_user.sql` | Remove **one** user by UUID. |
| `backend/scripts/sql/dba/dba_insert_user_email_password.sql` | Creates `dba_seed_email_user(...)`; run the **`SELECT` at the bottom** (not `DECLARE` lines alone). Uses `SECURITY DEFINER` with **`SET row_security TO off`** so `public.profiles` inserts succeed under RLS. If rows still missing, confirm the **`Messages`** tab shows the success notice and inspect `SELECT * FROM public.profiles WHERE email = …`. |
| `backend/scripts/sql/dba/dba_update_specific_user.sql` | Update profile (+ optional auth email/password). |

## After mass delete

Organizations, Hatch courses/modules, personas, CRM connections, etc., may remain. If you intend a **full tenant reset**, add separate truncation steps (commented hints in delete-all script).
