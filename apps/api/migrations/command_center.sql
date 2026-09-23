-- Command Center persistence (layouts + optional durable alerts).
-- Safe to apply on Supabase; RLS restricts to salesnest-admin.

CREATE TABLE IF NOT EXISTS public.dashboard_layouts (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  widget_order jsonb NOT NULL DEFAULT '[]'::jsonb,
  density text NOT NULL DEFAULT 'comfortable',
  role_view text NOT NULL DEFAULT 'all',
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.dashboard_layouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dashboard_layouts_admin_all ON public.dashboard_layouts;
CREATE POLICY dashboard_layouts_admin_all
  ON public.dashboard_layouts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('salesnest-admin', 'salesnest_admin')
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('salesnest-admin', 'salesnest_admin')
    )
  );

CREATE TABLE IF NOT EXISTS public.command_center_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  severity text NOT NULL,
  message text NOT NULL,
  source_module text NOT NULL,
  role_tags text[] NOT NULL DEFAULT ARRAY['all']::text[],
  href text,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS command_center_alerts_created_idx
  ON public.command_center_alerts (created_at DESC);

ALTER TABLE public.command_center_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS command_center_alerts_admin_read ON public.command_center_alerts;
CREATE POLICY command_center_alerts_admin_read
  ON public.command_center_alerts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('salesnest-admin', 'salesnest_admin')
    )
  );
