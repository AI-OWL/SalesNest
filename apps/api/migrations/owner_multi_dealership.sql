-- Group (owner) → dealership (admin/learner) hierarchy.
-- Safe to re-run.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'dealership',
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS location_name text,
  ADD COLUMN IF NOT EXISTS location_city text,
  ADD COLUMN IF NOT EXISTS location_region text;

CREATE INDEX IF NOT EXISTS organizations_parent_id_idx ON public.organizations (parent_id);
CREATE INDEX IF NOT EXISTS organizations_kind_idx ON public.organizations (kind);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_unit_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.owner_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS owner_announcements_group_id_idx
  ON public.owner_announcements (group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.owner_store_kpis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lead_to_sale_pct double precision,
  csi_score double precision,
  repair_order_efficiency double precision,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id)
);

-- Optional training overlays for portfolio demo / KPI backfill when Hatch telemetry is thin.
ALTER TABLE public.owner_store_kpis
  ADD COLUMN IF NOT EXISTS module_completion_pct double precision,
  ADD COLUMN IF NOT EXISTS active_new_hires integer,
  ADD COLUMN IF NOT EXISTS avg_onboarding_days double precision,
  ADD COLUMN IF NOT EXISTS high_risk_dropoffs integer,
  ADD COLUMN IF NOT EXISTS avg_quiz_score double precision,
  ADD COLUMN IF NOT EXISTS dna_completion_pct double precision;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('owner', 'admin', 'salesrep'));
