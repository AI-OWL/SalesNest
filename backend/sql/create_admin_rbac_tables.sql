-- Admin / RBAC / Audit tables for SalesNest (PostgreSQL / Supabase)
-- Safe to run multiple times (IF NOT EXISTS).

-- 1) Audit logs (administrative actions)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  target_profile_id uuid null references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text null,
  user_agent text null,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_actor_profile_id_idx on public.audit_logs(actor_profile_id);
create index if not exists audit_logs_action_idx on public.audit_logs(action);
create index if not exists audit_logs_created_at_idx on public.audit_logs(created_at desc);

-- 2) Role → Permission assignments
create table if not exists public.rbac_role_permissions (
  role text not null,
  permission_key text not null,
  created_at timestamptz not null default now(),
  primary key (role, permission_key)
);

create index if not exists rbac_role_permissions_role_idx on public.rbac_role_permissions(role);

-- 3) Update profiles role constraint + default to new taxonomy
-- IMPORTANT: we must drop the old constraint FIRST, otherwise any attempt
-- to set role='salesrep' will fail if the old constraint doesn't allow it.
do $$
declare r record;
begin
  -- Drop *any* CHECK constraint that references role (covers different names)
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on c.conrelid = t.oid
    join pg_namespace n on t.relnamespace = n.oid
    where n.nspname = 'public'
      and t.relname = 'profiles'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;

  -- 4) Normalize legacy roles to new taxonomy
  -- legacy: rep/user -> salesrep
  update public.profiles
  set role = 'salesrep'
  where role is null or role in ('rep', 'user');

  -- legacy: owner -> superadmin (some projects use 'owner' as highest role)
  update public.profiles
  set role = 'superadmin'
  where role = 'owner';

  -- Ensure default matches new taxonomy
  execute 'alter table public.profiles alter column role set default ''salesrep''';

  -- Re-add the correct constraint
  execute 'alter table public.profiles add constraint profiles_role_check check (role in (''salesrep'',''manager'',''admin'',''superadmin''))';
end $$;

