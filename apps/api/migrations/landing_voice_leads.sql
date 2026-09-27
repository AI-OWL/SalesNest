-- Public voice-practice leads captured before a visitor can start a demo call.
CREATE TABLE IF NOT EXISTS public.landing_voice_leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    phone_e164 text NOT NULL,
    domain_id text NOT NULL,
    domain_label text NOT NULL,
    scenario_id text NOT NULL,
    scenario_label text NOT NULL,
    persona_id text NOT NULL,
    buyer_name text NOT NULL,
    buyer_title text,
    buyer_gender text,
    opening_line text,
    fallback_line text,
    system_prompt text,
    status text NOT NULL DEFAULT 'pending',
    email_code_hash text,
    phone_code_hash text,
    code_expires_at timestamptz,
    verify_attempts integer NOT NULL DEFAULT 0,
    resend_count integer NOT NULL DEFAULT 0,
    last_code_sent_at timestamptz,
    email_verified_at timestamptz,
    phone_verified_at timestamptz,
    verified_at timestamptz,
    session_token_hash text,
    session_expires_at timestamptz,
    captured_at timestamptz NOT NULL DEFAULT now(),
    call_started_at timestamptz,
    call_ended_at timestamptz,
    email_delivered boolean NOT NULL DEFAULT false,
    sms_delivered boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS landing_voice_leads_captured_idx
    ON public.landing_voice_leads (captured_at DESC);
CREATE INDEX IF NOT EXISTS landing_voice_leads_email_idx
    ON public.landing_voice_leads (email);
CREATE INDEX IF NOT EXISTS landing_voice_leads_phone_idx
    ON public.landing_voice_leads (phone_e164);
CREATE INDEX IF NOT EXISTS landing_voice_leads_session_idx
    ON public.landing_voice_leads (session_token_hash);

ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS buyer_title text;
ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS buyer_gender text;
ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS opening_line text;
ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS fallback_line text;
ALTER TABLE public.landing_voice_leads ADD COLUMN IF NOT EXISTS system_prompt text;

CREATE TABLE IF NOT EXISTS public.landing_voice_scenario_drafts (
    id uuid PRIMARY KEY,
    domain_id text NOT NULL,
    domain_label text NOT NULL,
    scenarios jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
