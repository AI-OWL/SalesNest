-- SalesNest B2B billing, invoices, usage metering, and webhook idempotency.
-- Safe to re-run. Apply in the Supabase SQL editor or via psql.
--
-- Who pays:
--   * A dealership admin pays for their assigned rooftop.
--   * A group owner can pay once for multiple branches (portfolio mode).
-- Entitlements (plan + seats + status) are granted only after a verified
-- Stripe webhook, never from the checkout success page.

-- ---------------------------------------------------------------------------
-- Sequence used for SalesNest invoice numbers: SN-2026-001001
-- ---------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.salesnest_invoice_seq START WITH 1001;

-- ---------------------------------------------------------------------------
-- Organizations: Stripe ids live on the tenant so we can look them up fast.
-- The billing_accounts table is still the source of truth for plan + seats.
-- ---------------------------------------------------------------------------
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS stripe_customer_id text,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text,
  ADD COLUMN IF NOT EXISTS subscription_status text;

CREATE INDEX IF NOT EXISTS organizations_stripe_customer_id_idx
  ON public.organizations (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS organizations_stripe_subscription_id_idx
  ON public.organizations (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

-- Legacy user-level subscriptions table: also remember which org they bill for.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS subscriptions_organization_id_idx
  ON public.subscriptions (organization_id)
  WHERE organization_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- One paying customer per org (group or dealership).
-- billing_mode = dealership  → this rooftop only
-- billing_mode = portfolio   → owner paying for selected child rooftops
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.billing_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  billing_mode text NOT NULL DEFAULT 'dealership'
    CHECK (billing_mode IN ('dealership', 'portfolio')),
  stripe_customer_id text,
  stripe_subscription_id text,
  plan_type text NOT NULL DEFAULT 'none'
    CHECK (plan_type IN ('none', 'starter', 'growth', 'pro', 'enterprise')),
  billing_interval text NOT NULL DEFAULT 'month'
    CHECK (billing_interval IN ('month', 'year')),
  subscription_status text NOT NULL DEFAULT 'none',
  seat_quantity integer NOT NULL DEFAULT 3 CHECK (seat_quantity >= 3),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  canceled_at timestamptz,
  billed_email text,
  billed_name text,
  billing_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  tax_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS billing_accounts_stripe_customer_id_idx
  ON public.billing_accounts (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS billing_accounts_stripe_subscription_id_idx
  ON public.billing_accounts (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

-- Which rooftops a portfolio bill covers. A rooftop can only sit on one bill.
CREATE TABLE IF NOT EXISTS public.billing_account_locations (
  billing_account_id uuid NOT NULL REFERENCES public.billing_accounts(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (billing_account_id, organization_id),
  UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS billing_account_locations_org_idx
  ON public.billing_account_locations (organization_id);

-- Versioned caps. A mid-period plan change inserts a new row instead of
-- rewriting history. effective_until IS NULL means "this is the current row".
CREATE TABLE IF NOT EXISTS public.plan_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  billing_account_id uuid NOT NULL REFERENCES public.billing_accounts(id) ON DELETE CASCADE,
  plan_type text NOT NULL,
  seat_quantity integer NOT NULL,
  voice_minutes_per_rep integer NOT NULL,
  call_capture_per_rep integer NOT NULL,
  hatch_courses_per_org integer,
  hatch_regenerations integer NOT NULL DEFAULT 3,
  overage_voice_cents integer NOT NULL,
  overage_call_capture_cents integer NOT NULL,
  overage_hatch_cents integer NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plan_entitlements_account_current_idx
  ON public.plan_entitlements (billing_account_id, effective_from DESC)
  WHERE effective_until IS NULL;

-- SalesNest invoices (our copy, used for email + in-app history).
-- Stripe remains the payment ledger; this is the customer-facing document.
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  billing_account_id uuid NOT NULL REFERENCES public.billing_accounts(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  stripe_invoice_id text UNIQUE,
  invoice_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('draft', 'open', 'paid', 'void', 'uncollectible', 'past_due')),
  currency text NOT NULL DEFAULT 'usd',
  subtotal_cents integer NOT NULL DEFAULT 0,
  tax_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL DEFAULT 0,
  amount_paid_cents integer NOT NULL DEFAULT 0,
  amount_due_cents integer NOT NULL DEFAULT 0,
  period_start timestamptz,
  period_end timestamptz,
  issued_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz,
  paid_at timestamptz,
  hosted_invoice_url text,
  invoice_pdf_url text,
  seller_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  buyer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  email_sent_at timestamptz,
  email_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invoices_org_issued_idx
  ON public.invoices (organization_id, issued_at DESC);

CREATE INDEX IF NOT EXISTS invoices_account_issued_idx
  ON public.invoices (billing_account_id, issued_at DESC);

-- Stripe / provider event log. Insert with ON CONFLICT DO NOTHING.
CREATE TABLE IF NOT EXISTS public.processed_events (
  event_id text PRIMARY KEY,
  provider text NOT NULL DEFAULT 'stripe',
  payload_hash text,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS processed_events_processed_at_idx
  ON public.processed_events (processed_at DESC);

-- Failures from webhooks and background workers (full stack traces).
CREATE TABLE IF NOT EXISTS public.processing_errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage text NOT NULL,
  error_message text NOT NULL,
  stack_trace text,
  event_id text,
  organization_id uuid,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS processing_errors_created_at_idx
  ON public.processing_errors (created_at DESC);

CREATE INDEX IF NOT EXISTS processing_errors_stage_idx
  ON public.processing_errors (stage, created_at DESC);

-- Append-only billable events (voice, call-capture, Hatch, observability).
CREATE TABLE IF NOT EXISTS public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  billing_account_id uuid REFERENCES public.billing_accounts(id) ON DELETE SET NULL,
  rep_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  unit_count numeric(12, 4) NOT NULL DEFAULT 1,
  cogs_cents_at_event integer,
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS usage_events_org_period_idx
  ON public.usage_events (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS usage_events_org_type_idx
  ON public.usage_events (organization_id, event_type, created_at DESC);

-- Pre-aggregated totals per tenant / rep / period (filled by a rollup job).
CREATE TABLE IF NOT EXISTS public.billing_period_rollups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  billing_account_id uuid REFERENCES public.billing_accounts(id) ON DELETE SET NULL,
  rep_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  voice_minutes numeric(12, 4) NOT NULL DEFAULT 0,
  call_capture_calls integer NOT NULL DEFAULT 0,
  hatch_courses integer NOT NULL DEFAULT 0,
  cogs_cents integer NOT NULL DEFAULT 0,
  overage_cents integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Unique index that treats org-level rollups (rep_id NULL) as one row.
CREATE UNIQUE INDEX IF NOT EXISTS billing_period_rollups_org_rep_period_uidx
  ON public.billing_period_rollups (
    organization_id,
    COALESCE(rep_id, '00000000-0000-0000-0000-000000000000'::uuid),
    period_start
  );

-- Pinned COGS so historical cost attribution stays accurate after vendor repricing.
CREATE TABLE IF NOT EXISTS public.pinned_unit_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  cogs_cents integer NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS pinned_unit_costs_current_uidx
  ON public.pinned_unit_costs (event_type)
  WHERE effective_until IS NULL;

INSERT INTO public.pinned_unit_costs (event_type, cogs_cents, notes)
SELECT v.event_type, v.cogs_cents, v.notes
FROM (
  VALUES
    ('voice_minute_used', 3, 'Pinned COGS ~$0.0268/min from founder cost model'),
    ('call_capture_completed', 15, 'Pinned COGS ~$0.1533/call'),
    ('hatch_course_generated', 29, 'Pinned COGS ~$0.2885/course'),
    ('lesson_video_rendered', 6, 'Pinned COGS ~$0.0593/video'),
    ('dna_enrichment_run', 2, 'Observability only'),
    ('onboarding_rag_session', 1, 'Observability only')
) AS v(event_type, cogs_cents, notes)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.pinned_unit_costs p
  WHERE p.event_type = v.event_type
    AND p.effective_until IS NULL
);

-- Meeting analysis output from the payment-gated agent.
CREATE TABLE IF NOT EXISTS public.meeting_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  executive_summary text,
  action_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  objections jsonb NOT NULL DEFAULT '[]'::jsonb,
  sentiment text,
  source text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meeting_analyses_org_idx
  ON public.meeting_analyses (org_id, created_at DESC);

-- Tenant RLS (API role typically bypasses; this protects PostgREST / anon).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = '_enable_org_rls'
  ) THEN
    PERFORM public._enable_org_rls('billing_accounts', 'organization_id');
    PERFORM public._enable_org_rls('billing_account_locations', 'organization_id');
    PERFORM public._enable_org_rls('invoices', 'organization_id');
    PERFORM public._enable_org_rls('usage_events', 'organization_id');
    PERFORM public._enable_org_rls('billing_period_rollups', 'organization_id');
    PERFORM public._enable_org_rls('meeting_analyses', 'org_id');
  END IF;
END $$;
