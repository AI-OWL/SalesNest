/**
 * Backend → Frontend type adapter for Hatch Course Rooms.
 *
 * Transforms backend enrollment/module API responses into the
 * Course / Module / Block shapes that CourseRoomsOverview and ModuleRoom expect.
 *
 * Handles backward compatibility:
 *   reading     → read
 *   inline_quiz → quiz
 *   inline_call → interactive_call
 */

import type {
  Block,
  BlockType,
  Course,
  Module,
  ModuleDifficulty,
} from './types';

// ---------------------------------------------------------------------------
// Backend API shapes (matching hatch-learning/api types)
// ---------------------------------------------------------------------------

interface BackendContentBlock {
  id: string;
  block_type: string;
  order_index: number;
  title: string | null;
  content: Record<string, unknown> | null;
  is_completed?: boolean;
}

interface BackendModuleSummary {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  status: string;
  progress_status: string;
  blocks_completed: number;
  blocks_total: number;
}

interface BackendModuleDetail {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  content_blocks: BackendContentBlock[];
  progress_status: string;
  blocks_completed: string[];
}

interface BackendEnrollment {
  id: string;
  course_id: string;
  course_title: string;
  course_description: string | null;
  modules: BackendModuleSummary[];
}

// ---------------------------------------------------------------------------
// Block type mapping (legacy → new)
// ---------------------------------------------------------------------------

const BLOCK_TYPE_MAP: Record<string, BlockType> = {
  module_intro: 'intro',
  read: 'read',
  concept: 'read',
  key_takeaway: 'key_takeaway',
  checkpoint: 'quiz',
  quick_answer: 'quick_answer',
  good_bad: 'game_plan',
  roleplay: 'interactive_call',
  flashcard: 'flashcard',
  icp_profile_highlight: 'icp_profile_highlight',
  signal_match: 'signal_match',
  reflection: 'debrief',
  intro: 'intro',
  game_plan: 'game_plan',
  quiz: 'quiz',
  interactive_call: 'interactive_call',
  debrief: 'debrief',
  reading: 'read',
  inline_quiz: 'quiz',
  inline_call: 'interactive_call',
};

function mapBlockType(raw: string): BlockType {
  return BLOCK_TYPE_MAP[raw] ?? 'read';
}

// ---------------------------------------------------------------------------
// Legacy content transformers
// ---------------------------------------------------------------------------

/** Transform old `reading` content { markdown } to `read` content { body }. */
function transformReadingContent(
  content: Record<string, unknown>
): Record<string, unknown> {
  if ('body' in content) return content; // already new format
  return {
    body: (content.markdown as string) ?? '',
    ...content,
  };
}

/** Transform old `inline_quiz` content to `quiz` content { questions[] }. */
function transformInlineQuizContent(
  content: Record<string, unknown>
): Record<string, unknown> {
  if ('questions' in content) return content; // already new format
  // Legacy: single question at top level → wrap in questions array
  return {
    questions: [
      {
        scenario: (content.question as string) ?? (content.scenario as string) ?? '',
        options: (content.options as string[]) ?? [],
        correctIndex: (content.correct_index as number) ?? (content.correctIndex as number) ?? 0,
        feedbackRight: (content.explanation as string) ?? (content.feedbackRight as string) ?? '',
        feedbackWrong: (content.feedbackWrong as string) ?? '',
      },
    ],
  };
}

/** Transform old `inline_call` content to `interactive_call` content. */
function transformInlineCallContent(
  content: Record<string, unknown>
): Record<string, unknown> {
  if ('persona' in content || 'coachingHints' in content) return content; // already new format
  const persona = content.persona_config as Record<string, unknown> | undefined;
  return {
    scenario: (content.scenario as string) ?? '',
    persona: persona
      ? `${persona.role ?? ''}, ${persona.industry ?? ''}`.trim()
      : '',
    emotion: 'neutral' as const,
    phases: ['discovery', 'pitch', 'objection', 'close'],
    coachingHints: (content.objectives as string[]) ?? [],
  };
}

function transformContent(
  blockType: BlockType,
  rawType: string,
  content: Record<string, unknown>
): Record<string, unknown> {
  // If block was already a new type, pass through
  if (rawType === (blockType as string) && rawType !== 'reading' && rawType !== 'inline_quiz' && rawType !== 'inline_call') {
    return content;
  }
  // Legacy transforms
  if (rawType === 'reading') return transformReadingContent(content);
  if (rawType === 'inline_quiz') return transformInlineQuizContent(content);
  if (rawType === 'inline_call') return transformInlineCallContent(content);
  return content;
}

// ---------------------------------------------------------------------------
// Public adapters
// ---------------------------------------------------------------------------

/** Transform a single backend content block to a frontend Block. */
export function adaptBlock(backendBlock: BackendContentBlock): Block {
  const mappedType = mapBlockType(backendBlock.block_type);
  const content = transformContent(
    mappedType,
    backendBlock.block_type,
    (backendBlock.content ?? {}) as Record<string, unknown>
  );

  return {
    type: mappedType,
    id: backendBlock.id,
    title: backendBlock.title ?? `Block ${backendBlock.order_index}`,
    content,
  } as unknown as Block;
}

/** Estimate difficulty from module position in course. */
function estimateDifficulty(orderIndex: number, totalModules: number): ModuleDifficulty {
  const ratio = orderIndex / Math.max(totalModules, 1);
  if (ratio < 0.33) return 'easy';
  if (ratio < 0.66) return 'medium';
  return 'hard';
}

/** Transform a backend module detail (with blocks) to a frontend Module. */
export function adaptModuleDetail(
  detail: BackendModuleDetail,
  totalModules: number = 1
): Module {
  const blocks = [...detail.content_blocks]
    .sort((a, b) => a.order_index - b.order_index)
    .map(adaptBlock);

  return {
    id: detail.id,
    title: detail.title,
    description: detail.description ?? '',
    difficulty: estimateDifficulty(detail.order_index, totalModules),
    estMinutes: Math.max(5, blocks.length * 3),
    blocks,
  };
}

/** Transform a backend module summary (no blocks yet) to a frontend Module with empty blocks. */
function adaptModuleSummary(
  summary: BackendModuleSummary,
  totalModules: number
): Module {
  return {
    id: summary.id,
    title: summary.title,
    description: summary.description ?? '',
    difficulty: estimateDifficulty(summary.order_index, totalModules),
    estMinutes: Math.max(5, summary.blocks_total * 3),
    blocks: [], // Blocks loaded on demand when entering the module
  };
}

/** Transform a backend enrollment response to a frontend Course. */
export function adaptEnrollmentToCourse(enrollment: BackendEnrollment): Course {
  const totalModules = enrollment.modules.length;
  const modules = [...enrollment.modules]
    .sort((a, b) => a.order_index - b.order_index)
    .map((m) => adaptModuleSummary(m, totalModules));

  return {
    id: enrollment.course_id,
    title: enrollment.course_title,
    description: enrollment.course_description ?? '',
    modules,
  };
}
