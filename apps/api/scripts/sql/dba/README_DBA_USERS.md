# DBA scripts — users (`profiles` + `auth.users`)

These scripts are written for **PostgreSQL**, matching SalesNest backend models under `backend/app/models/`.

## Before you run anything

1. **Take a backup** (`pg_dump` or Supabase dashboard backup).
2. Run inside a **`BEGIN` … `COMMIT`** first as a dry-run, or **`ROLLBACK`** instead of commit.
3. **Supabase only:** use the SQL Editor with sufficient privilege, or `psql` as `postgres`. Do **not** run destructive scripts against production without approval.
4. **`audit_logs` column names:** the repo’s ORM uses `actor_profile_id` / `target_profile_id`. An older migration used `actor_id`. If your database still has `actor_id`, adjust the `DELETE` / `UPDATE` statements accordingly (search for `audit_logs` in each script).
5. **`analytics` schema:** if `analytics` was never created, comment out or skip those blocks (each script uses `IF EXISTS` where practical).

## Identity model

- Application users are **`public.profiles`**, keyed by **`id` = `auth.users.id`** (standard Supabase pattern).
- Many child tables use **`ON DELETE CASCADE`** from `profiles`; several **do not** (notably `training_sessions`, `subscriptions`, `user_gamification`, `xp_events`, `user_achievements`, `leads`, `skill_scores`), so deletes must respect order or Postgres will reject the transaction.

## Script map

| File | Purpose |
|------|---------|
| `backend/scripts/sql/dba/dba_delete_all_users.sql` | Nuclear: remove **all** user-linked rows, all `profiles`, then auth. |
| `backend/scripts/sql/dba/dba_delete_specific_user.sql` | Remove **one** user by UUID. |
| `backend/scripts/sql/dba/dba_insert_user_email_password.sql` | Email/password user + identity + profile (any role). |
| `backend/scripts/sql/dba/dba_insert_admin_user.sql` | **Workspace admin**: org + auth user + `profiles.role = admin`. |
| `backend/scripts/sql/dba/dba_update_specific_user.sql` | Update profile (+ optional auth email/password). |

## After mass delete

Organizations, Hatch courses/modules, personas, CRM connections, etc., may remain. If you intend a **full tenant reset**, add separate truncation steps (commented hints in delete-all script).

## Create a workspace admin (`dba_insert_admin_user.sql`)

1. Open `apps/api/scripts/sql/dba/dba_insert_admin_user.sql`.
2. Edit the `DECLARE` block at the top:
   - `v_email`, `v_password`, `v_full_name`
   - `v_org_name` (new workspace) or set `v_create_new_org := false` and `v_existing_org_id`
   - `v_onboarding_completed` — `false` (default) sends the user through onboarding; `true` lands them in the app immediately
3. Run in Supabase SQL Editor (or `psql`).
4. Sign in at `/auth/login`.

For a simple rep or generic user without a new org, use `dba_insert_user_email_password.sql` instead.
