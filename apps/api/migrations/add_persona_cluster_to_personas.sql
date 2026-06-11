-- Migration: Add persona_cluster column to personas table
-- Date: 2026-01-02

-- Add persona_cluster column (Strategist, Explorer, Supporter, Doer)
ALTER TABLE public.personas
ADD COLUMN IF NOT EXISTS personality_type_16 character varying;

ALTER TABLE public.personas
ADD COLUMN IF NOT EXISTS persona_cluster character varying;

ALTER TABLE public.personas
ADD COLUMN IF NOT EXISTS big5_traits jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.personas
ADD COLUMN IF NOT EXISTS source_lead_id uuid;

-- Add foreign key constraint for source_lead_id (drop first if exists to avoid errors)
ALTER TABLE public.personas
DROP CONSTRAINT IF EXISTS personas_source_lead_id_fkey;

ALTER TABLE public.personas
ADD CONSTRAINT personas_source_lead_id_fkey 
FOREIGN KEY (source_lead_id) 
REFERENCES public.leads(id) 
ON DELETE SET NULL;

-- Add comments to columns for documentation
COMMENT ON COLUMN public.personas.personality_type_16 IS '16 personality type with modifier (e.g., ENTJ-A, INFP-T)';
COMMENT ON COLUMN public.personas.persona_cluster IS 'Persona cluster (e.g., Strategist, Explorer, Supporter, Doer, or any custom cluster)';
COMMENT ON COLUMN public.personas.big5_traits IS 'Big 5 personality traits (0-100 each): {openness, conscientiousness, extraversion, agreeableness, neuroticism}';
COMMENT ON COLUMN public.personas.source_lead_id IS 'ID of lead this persona was generated from';
