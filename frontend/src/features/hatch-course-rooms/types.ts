/**
 * Hatch Course Rooms — Screen-based types.
 *
 * All blocks use the new screen UI (ScreenContent). Block = Screen.
 * Re-exports ScreenType from screenFlowTypes for convenience.
 */

import type { Screen, ScreenType } from './screenFlow/screenFlowTypes';

// ---------------------------------------------------------------------------
// Block = Screen (all content uses new screen UI)
// ---------------------------------------------------------------------------

/** Block is a Screen — backend content_blocks are adapted to Screen shape. */
export type Block = Screen;

export type BlockType = ScreenType;

// ---------------------------------------------------------------------------
// Module
// ---------------------------------------------------------------------------

export type ModuleDifficulty = 'easy' | 'medium' | 'hard';

export interface EndOfModulePracticeConfig {
  enabled?: boolean;
  scenario_description?: string;
  scenario?: string;
  focus_skills?: string[];
  objectives?: string[];
  required_score?: number;
  max_attempts?: number;
  persona_config?: Record<string, unknown>;
}

export interface ModulePracticeProgress {
  passed?: boolean;
  last_score?: number;
  attempts?: number;
}

export interface Module {
  id: string;
  title: string;
  description: string;
  /** 1-based position in the new-hire course (from hatch_modules.order_index). */
  orderIndex?: number;
  difficulty: ModuleDifficulty;
  estMinutes: number;
  blocks: Block[];
  /** When "arena", module uses dynamic arena flow (Module 4). */
  archetype?: string | null;
  /** Screen type sequence; for arena only arena_intro is static. */
  block_flow?: string[] | null;
  /** From `module_metadata.end_of_module_practice` when present. */
  endOfModulePractice?: EndOfModulePracticeConfig | null;
  /** Learner progress for the end-of-module voice gate. */
  modulePracticeProgress?: ModulePracticeProgress | null;
  /**
   * From Hatch enrollment / module APIs (`progress_status`). When present, the training
   * pipeline treats this as the source of truth for “module complete” instead of localStorage
   * AI-call flags alone (avoids stale browser state showing a module done when the server has not).
   */
  progressStatus?: string | null;
  /** Block UUIDs completed on the server (sequential unlock). */
  blocksCompleted?: string[];
}

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------

export interface Course {
  id: string;
  title: string;
  description: string;
  modules: Module[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function getBlockId(block: Block): string {
  return block.id;
}
