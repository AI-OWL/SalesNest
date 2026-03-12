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

export interface Module {
  id: string;
  title: string;
  description: string;
  difficulty: ModuleDifficulty;
  estMinutes: number;
  blocks: Block[];
  /** When "arena", module uses dynamic arena flow (Module 4). */
  archetype?: string | null;
  /** Screen type sequence; for arena only arena_intro is static. */
  block_flow?: string[] | null;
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
