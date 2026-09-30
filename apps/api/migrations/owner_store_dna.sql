-- Per-store Company Information assignment and completion (owner onboarding).
-- DNA content remains one company_dna row per organization; these columns
-- are the product gate so completion belongs to the store, not the person.

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS dna_setup_mode TEXT,
  ADD COLUMN IF NOT EXISTS dna_assignee_email TEXT,
  ADD COLUMN IF NOT EXISTS dna_completed_at TIMESTAMPTZ;

COMMENT ON COLUMN organizations.dna_setup_mode IS
  'self | invite | later | done — who should run Company Information for this dealership';
COMMENT ON COLUMN organizations.dna_assignee_email IS
  'Manager email when dna_setup_mode is invite';
COMMENT ON COLUMN organizations.dna_completed_at IS
  'When Company Information for this store passed the onboarding completeness gate';
