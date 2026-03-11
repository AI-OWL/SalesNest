-- Arena state for Module 4 (Perfect Process) adaptive training loop.
-- Stored as JSONB on hatch_module_progress.

ALTER TABLE hatch_module_progress
  ADD COLUMN IF NOT EXISTS arena_state JSONB DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_module_progress_arena_active
  ON hatch_module_progress ((arena_state->>'status'))
  WHERE arena_state IS NOT NULL;

COMMENT ON COLUMN hatch_module_progress.arena_state IS 'ArenaState JSON for Module 4: current_stage, prospect, session_history, etc.';

-- Archetype for modules: 'arena' = dynamic arena flow, null = normal static flow.
ALTER TABLE hatch_modules
  ADD COLUMN IF NOT EXISTS archetype VARCHAR(32) DEFAULT NULL;

COMMENT ON COLUMN hatch_modules.archetype IS 'Module type: arena = Module 4 adaptive call loop; null = static block flow.';
