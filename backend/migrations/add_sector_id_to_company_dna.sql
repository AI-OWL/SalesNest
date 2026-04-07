-- Add industry sector registry id for voice + scenario context (nullable for existing rows).
ALTER TABLE company_dna
  ADD COLUMN IF NOT EXISTS sector_id VARCHAR(128);

COMMENT ON COLUMN company_dna.sector_id IS 'Registry key e.g. real_estate, saas_b2b, or other:Custom label';
