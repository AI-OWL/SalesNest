-- Lead Intelligence: flexible JSON for webhook payloads + automotive fields
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS lead_metadata JSONB DEFAULT '{}'::jsonb;
