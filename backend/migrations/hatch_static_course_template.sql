-- Add block_flow to hatch_modules for static course structure.
-- block_flow is a JSON array of screen types (e.g. ["intro", "read", "quiz", "complete"]).
ALTER TABLE hatch_modules
  ADD COLUMN IF NOT EXISTS block_flow JSONB DEFAULT NULL;

COMMENT ON COLUMN hatch_modules.block_flow IS 'Static block flow: ordered list of screen types. When set, content generation produces exactly these types in order.';
