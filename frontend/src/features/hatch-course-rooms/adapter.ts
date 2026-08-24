/**
 * Backend → Frontend adapter for Hatch Course Rooms.
 *
 * Transforms backend content_blocks into Screen shape for ScreenFlowRenderer.
 * All blocks use the new screen UI (ScreenContent).
 */

import type {
  Block,
  Course,
  EndOfModulePracticeConfig,
  Module,
  ModuleDifficulty,
  ModulePracticeProgress,
} from './types';
import type { Screen, ScreenType } from './screenFlow/screenFlowTypes';
import { blockContentRecord } from '@/lib/hatch/normalizeBlockContent';
import { normalizeIntroPayload } from './screenFlow/normalizeIntroPayload';
import { normalizeActivityPayload } from './screenFlow/normalizeActivityPayload';
import { normalizeReadPayload } from './screenFlow/normalizeReadPayload';
import {
  isSalesRampReadScreenType,
  SALES_RAMP_READ_SCREEN_TYPES,
} from './screenFlow/salesRampReadTypes';

// ---------------------------------------------------------------------------
// Backend API shapes
// ---------------------------------------------------------------------------

interface BackendContentBlock {
  id: string;
  block_type: string;
  order_index: number;
  title: string | null;
  /** JSON object from API; rarely a JSON string if stored double-encoded. */
  content: Record<string, unknown> | string | null;
  is_completed?: boolean;
  is_locked?: boolean;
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
  block_flow?: string[] | null;
  archetype?: string | null;
  end_of_module_practice?: Record<string, unknown> | null;
  module_practice_progress?: Record<string, unknown> | null;
}

interface BackendEnrollment {
  id: string;
  course_id: string;
  course_title: string;
  course_description: string | null;
  modules: BackendModuleSummary[];
}

// ---------------------------------------------------------------------------
// Screen types (from screenFlowTypes)
// ---------------------------------------------------------------------------

const SCREEN_TYPES: ScreenType[] = [
  'intro',
  'tutor_welcome',
  'lesson_video',
  'read',
  'read_company_who_we_are',
  'read_company_examples',
  'read_company_mission_values',
  'read_role_understanding',
  'read_role_examples',
  'read_role_business_impact',
  'read_role_performance',
  'read_role_kpi_examples',
  'read_icp_prospect',
  'read_icp_examples',
  'read_icp_pain',
  'read_icp_emotions',
  'read_icp_pain_examples',
  'read_icp_motivations',
  'read_icp_motivation_examples',
  'read_icp_communication',
  'read_icp_personality_conscientious',
  'read_icp_personality_dominant',
  'read_icp_personality_influencer',
  'read_icp_personality_skeptical',
  'read_icp_personality_steady',
  'read_pitch_structure',
  'read_pitch_examples',
  'read_pitch_practice_intro',
  'read_pitch_delivery',
  'read_pitch_delivery_examples',
  'read_pitch_delivery_practice',
  'read_pitch_customer_focus',
  'read_pitch_customer_examples',
  'read_pitch_engagement_practice',
  'quiz',
  'complete',
  'activity_so_what',
  'activity_pitch_judge',
  'activity_signal_decoder',
  'activity_call_kill',
  'activity_objection_autopsy',
  'activity_qualification_funnel',
  'activity_linkedin_autopsy',
  'activity_personality_jukebox',
  'activity_iceberg_dig',
  'activity_push_or_pause',
  'activity_wire_tap',
  'activity_conversation_mix',
  'checkpoint_fill_blank',
  'checkpoint_traffic_light',
  'checkpoint_predict_reveal',
  'checkpoint_tune_the_line',
  'checkpoint_build_response',
  'checkpoint_circle_category',
  'checkpoint_rank_priority',
  'read_personality_types',
  'note_icp_verify',
  'note_personality_adapt',
  'arena_intro',
  'situation_brief',
  'situation_brief_2',
  'arena_call',
  'arena_mentor',
  'module_assessment',
  'module_assessment_report',
  ...SALES_RAMP_READ_SCREEN_TYPES,
];

function isScreenType(raw: string): raw is ScreenType {
  return SCREEN_TYPES.includes(raw as ScreenType) || isSalesRampReadScreenType(raw);
}

/** Map legacy block_type to screen type (for backward compat with old DB rows). */
const LEGACY_TO_SCREEN: Record<string, ScreenType> = {
  /** Removed screen type; old course rows map to read so the flow does not break. */
  activity_bridge_builder: 'read',
  activity_prospect_newspaper: 'read',
  activity_discovery_call_scanner: 'read',
  /** Renamed activity — same payload, new UI. */
  activity_dressing_room: 'activity_conversation_mix',
  reading: 'read',
  inline_quiz: 'quiz',
  inline_call: 'arena_call',
  module_intro: 'intro',
  concept: 'read',
  checkpoint: 'quiz',
  good_bad: 'activity_pitch_judge',
  roleplay: 'arena_call',
  reflection: 'complete',
  debrief: 'complete',
};

function mapToScreenType(raw: string): ScreenType {
  if (isScreenType(raw)) return raw;
  return LEGACY_TO_SCREEN[raw] ?? 'read';
}

/** Transform backend content to screen payload. Legacy shapes → screen payload. */
function contentToPayload(
  rawType: string,
  screenType: ScreenType,
  content: Record<string, unknown>
): Record<string, unknown> {
  // Legacy reading → read payload (blocks array)
  if (rawType === 'reading' && !content.blocks) {
    const body = (content.markdown as string) ?? (content.body as string) ?? '';
    return {
      title: (content.title as string) ?? 'Read',
      blocks: [{ type: 'paragraph' as const, content: body }],
    };
  }
  // Legacy inline_quiz or quiz with questions[] — keep the full set for MCQ.
  if ((rawType === 'inline_quiz' || rawType === 'quiz') && content.questions && Array.isArray(content.questions)) {
    const questions = (content.questions as Record<string, unknown>[]).map((q) => ({
      question: (q.scenario as string) ?? (q.question as string) ?? '',
      options: (q.options as string[]) ?? [],
      correctIndex: (q.correctIndex as number) ?? (q.correct_index as number) ?? (q.correct_answer as number) ?? 0,
      feedbackRight: (q.feedbackRight as string) ?? (q.explanation as string) ?? '',
      feedbackWrong: (q.feedbackWrong as string) ?? '',
      explanation: (q.explanation as string) ?? (q.feedbackRight as string) ?? '',
    }));
    const first = questions[0];
    if (first) {
      return {
        ...first,
        questions,
      };
    }
  }
  if (rawType === 'inline_quiz' && !content.question && !content.payload) {
    const q = content;
    return {
      question: (q.question as string) ?? (q.scenario as string) ?? '',
      options: (q.options as string[]) ?? [],
      correctIndex: (q.correct_index as number) ?? (q.correctIndex as number) ?? 0,
      feedbackRight: (q.explanation as string) ?? (q.feedbackRight as string) ?? '',
      feedbackWrong: (q.feedbackWrong as string) ?? '',
    };
  }
  // Legacy intro (old block shape) → intro payload
  if (screenType === 'intro' && content.body && !content.payload) {
    return normalizeIntroPayload({
      title: (content.title as string) ?? 'Welcome',
      body: content.body as string,
      whatYoullDo: content.whatYoullDo as string[] | undefined,
    }) as unknown as Record<string, unknown>;
  }
  if (screenType === 'intro') {
    return normalizeIntroPayload(content) as unknown as Record<string, unknown>;
  }
  if (screenType.startsWith('activity_')) {
    return normalizeActivityPayload(screenType, content);
  }
  if (screenType.startsWith('checkpoint_')) {
    return unwrapNestedScreenPayload(screenType, content);
  }
  // Already screen payload or generic
  return content;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}

const CHECKPOINT_CORE_KEYS = [
  'sentence',
  'question',
  'items',
  'chips',
  'variants',
  'buyerLine',
  'options',
  'categories',
] as const;

function hasCheckpointCoreFields(value: Record<string, unknown>): boolean {
  return CHECKPOINT_CORE_KEYS.some((key) => {
    const field = value[key];
    if (field == null || field === '') return false;
    if (Array.isArray(field) && field.length === 0) return false;
    return true;
  });
}

function asCheckpointText(value: unknown): string {
  const parsed = parseMaybeJson(value);
  if (typeof parsed === 'string') return parsed;
  if (typeof parsed === 'number' && Number.isFinite(parsed)) return String(parsed);
  if (isPlainRecord(parsed)) {
    return asCheckpointText(parsed.text ?? parsed.label ?? parsed.value ?? parsed.sentence);
  }
  return '';
}

function asCheckpointTextList(value: unknown): string[] {
  const parsed = parseMaybeJson(value);
  if (!Array.isArray(parsed)) {
    const single = asCheckpointText(parsed);
    return single ? [single] : [];
  }
  return parsed.map(asCheckpointText).filter((item) => item.length > 0);
}

function asCheckpointItems(
  value: unknown,
  withZone: boolean,
): Array<{ id: string; text: string; zone?: 'green' | 'yellow' | 'red' }> {
  const parsed = parseMaybeJson(value);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item, index) => {
    if (typeof item === 'string') {
      return { id: `item-${index + 1}`, text: item, ...(withZone ? { zone: 'green' as const } : {}) };
    }
    const row = isPlainRecord(item) ? item : {};
    const zoneRaw = String(row.zone ?? '').toLowerCase();
    const zone =
      zoneRaw === 'green' || zoneRaw === 'yellow' || zoneRaw === 'red' ? zoneRaw : 'green';
    return {
      id: asCheckpointText(row.id) || `item-${index + 1}`,
      text: asCheckpointText(
        row.text ?? row.label ?? row.value ?? row.title ?? row.name ?? row.item,
      ),
      ...(withZone ? { zone } : {}),
    };
  });
}

/**
 * Unwrap LLM nesting ({ payload: {...} }, { content: {...} }, or { [block_type]: {...} })
 * and coerce option/item shapes so checkpoint screens receive flat config fields.
 */
function unwrapNestedScreenPayload(
  screenType: string,
  content: Record<string, unknown>,
): Record<string, unknown> {
  let result: Record<string, unknown> = { ...content };

  for (let i = 0; i < 4; i++) {
    let changed = false;
    const typed = parseMaybeJson(result[screenType]);
    if (isPlainRecord(typed) && hasCheckpointCoreFields(typed) && !hasCheckpointCoreFields(result)) {
      const rest = { ...result };
      delete rest[screenType];
      result = { ...rest, ...typed };
      changed = true;
    }
    for (const wrapKey of ['payload', 'content', 'data'] as const) {
      const wrapped = parseMaybeJson(result[wrapKey]);
      if (!isPlainRecord(wrapped) || !hasCheckpointCoreFields(wrapped)) continue;
      if (hasCheckpointCoreFields(result)) continue;
      const rest = { ...result };
      delete rest[wrapKey];
      result = { ...rest, ...wrapped };
      changed = true;
      break;
    }
    if (!changed) break;
  }

  const options = asCheckpointTextList(result.options);
  const chips = asCheckpointTextList(result.chips);
  const variants = asCheckpointTextList(result.variants);
  const categories = asCheckpointTextList(result.categories);
  const coerced: Record<string, unknown> = { ...result };

  if (typeof result.sentence !== 'string') coerced.sentence = asCheckpointText(result.sentence);
  if (typeof result.question !== 'string') coerced.question = asCheckpointText(result.question);
  if (typeof result.prompt !== 'string') coerced.prompt = asCheckpointText(result.prompt);
  if (typeof result.reveal !== 'string') coerced.reveal = asCheckpointText(result.reveal);
  if (typeof result.buyerLine !== 'string') coerced.buyerLine = asCheckpointText(result.buyerLine);
  if (typeof result.correct !== 'string') coerced.correct = asCheckpointText(result.correct);
  if (typeof result.leftLabel !== 'string') coerced.leftLabel = asCheckpointText(result.leftLabel);
  if (typeof result.rightLabel !== 'string') coerced.rightLabel = asCheckpointText(result.rightLabel);
  if (typeof result.greenLabel !== 'string') coerced.greenLabel = asCheckpointText(result.greenLabel);
  if (typeof result.yellowLabel !== 'string') coerced.yellowLabel = asCheckpointText(result.yellowLabel);
  if (typeof result.redLabel !== 'string') coerced.redLabel = asCheckpointText(result.redLabel);

  if (Array.isArray(result.options) || options.length) coerced.options = options.length ? options : result.options;
  if (Array.isArray(result.chips) || chips.length) coerced.chips = chips.length ? chips : result.chips;
  if (Array.isArray(result.variants) || variants.length) coerced.variants = variants.length ? variants : result.variants;
  if (Array.isArray(result.categories) || categories.length) {
    coerced.categories = categories.length ? categories : result.categories;
  }

  if (screenType === 'checkpoint_traffic_light' && result.items != null) {
    coerced.items = asCheckpointItems(result.items, true);
  }
  if (screenType === 'checkpoint_rank_priority') {
    const rankRaw =
      result.items ?? result.rankItems ?? result.ranking ?? result.priorities ?? [];
    coerced.items = asCheckpointItems(rankRaw, false);
  }

  const idx = result.correctIndex;
  if (typeof idx === 'string' && (idx === '0' || idx === '1')) coerced.correctIndex = Number(idx);
  if (typeof result.correctMin === 'string' && result.correctMin.trim()) {
    coerced.correctMin = Number(result.correctMin);
  }
  if (typeof result.correctMax === 'string' && result.correctMax.trim()) {
    coerced.correctMax = Number(result.correctMax);
  }

  return coerced;
}

// ---------------------------------------------------------------------------
// Public adapters
// ---------------------------------------------------------------------------

/**
 * Normalize raw DB / API block content for the admin editor (same coercion as learner flow).
 * Unwraps nested payload keys, legacy quiz shapes, activity aliases, and read moments.
 */
export function normalizeBlockContentForEditor(
  blockType: string,
  rawContent: unknown,
): Record<string, unknown> {
  const content = blockContentRecord(rawContent);
  const screenType = mapToScreenType(blockType);

  if (
    screenType.startsWith('read') ||
    blockType === 'reading' ||
    blockType === 'concept' ||
    blockType.startsWith('read_')
  ) {
    const read = normalizeReadPayload(blockType, content);
    const out: Record<string, unknown> = {
      title: read.title,
      moments: read.moments ?? [],
    };
    if (read.eyebrow) out.eyebrow = read.eyebrow;
    if (Array.isArray(content.cards) && content.cards.length > 0) {
      out.cards = content.cards;
    }
    if (
      (!read.moments || read.moments.length === 0) &&
      Array.isArray(content.blocks) &&
      content.blocks.length > 0
    ) {
      out.blocks = content.blocks;
    }
    if (typeof content.body === 'string' && content.body.trim()) {
      out.body = content.body;
    }
    return out;
  }

  return contentToPayload(blockType, screenType, content);
}

/** Transform a backend content block to a Screen (Block). */
export function adaptBlock(backendBlock: BackendContentBlock): Block {
  const rawType = backendBlock.block_type;
  const screenType = mapToScreenType(rawType);
  const raw = backendBlock.content;
  let content: Record<string, unknown> = {};
  if (raw != null) {
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          content = parsed as Record<string, unknown>;
        }
      } catch {
        content = {};
      }
    } else if (typeof raw === "object" && !Array.isArray(raw)) {
      content = raw as Record<string, unknown>;
    }
  }
  const payload = contentToPayload(rawType, screenType, content);

  // Prefer content titles → topic → DB block title; avoid bare "Read".
  if (
    screenType.startsWith('read') ||
    rawType === 'reading' ||
    rawType === 'concept' ||
    rawType.startsWith('read_')
  ) {
    const read = normalizeReadPayload(rawType, content, {
      blockTitle: backendBlock.title,
    });
    return {
      id: backendBlock.id,
      type: screenType,
      payload: {
        ...content,
        title: read.title,
        moments: read.moments,
        ...(read.eyebrow ? { eyebrow: read.eyebrow } : {}),
        __blockTitle: backendBlock.title ?? undefined,
      },
    } as Block;
  }

  return {
    id: backendBlock.id,
    type: screenType,
    payload,
  } as Block;
}

function estimateDifficulty(orderIndex: number, totalModules: number): ModuleDifficulty {
  const ratio = orderIndex / Math.max(totalModules, 1);
  if (ratio < 0.33) return 'easy';
  if (ratio < 0.66) return 'medium';
  return 'hard';
}

function isTheoryBlockType(blockType: string): boolean {
  const bt = (blockType || '').trim().toLowerCase();
  return bt === 'read' || bt.startsWith('read_') || bt === 'reading' || bt === 'concept';
}

/**
 * Ensure learner order is always Watch → theory for every lesson.
 * Inserts a placeholder lesson_video screen when a theory block lacks one.
 */
function ensureVideoBeforeEachTheory(
  sorted: BackendContentBlock[],
): BackendContentBlock[] {
  const out: BackendContentBlock[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const block = sorted[i];
    const bt = (block.block_type || '').trim().toLowerCase();
    if (isTheoryBlockType(bt)) {
      const prev = out[out.length - 1];
      const prevIsVideo =
        prev && (prev.block_type || '').trim().toLowerCase() === 'lesson_video';
      if (!prevIsVideo) {
        out.push({
          id: `video-slot-${block.id}`,
          block_type: 'lesson_video',
          order_index: block.order_index - 0.5,
          title: `Watch: ${block.title || 'Lesson'}`,
          content: {
            title: block.title || 'Lesson',
            videoUrl: '',
            sourceBlockId: block.id,
            source: 'course_video_pipeline',
          },
        });
      }
    }
    out.push(block);
  }
  return out;
}

/** Transform a backend module detail (with blocks) to a frontend Module. */
export function adaptModuleDetail(
  detail: BackendModuleDetail,
  totalModules: number = 1
): Module {
  const sorted = [...detail.content_blocks].sort((a, b) => a.order_index - b.order_index);
  const blocks = ensureVideoBeforeEachTheory(sorted).map(adaptBlock);

  const eomp = detail.end_of_module_practice;
  const mpp = detail.module_practice_progress;

  return {
    id: detail.id,
    title: detail.title,
    description: detail.description ?? '',
    orderIndex: detail.order_index,
    difficulty: estimateDifficulty(detail.order_index, totalModules),
    estMinutes: Math.max(5, blocks.length * 3),
    blocks,
    block_flow: detail.block_flow ?? null,
    archetype: detail.archetype ?? null,
    progressStatus: detail.progress_status ?? null,
    endOfModulePractice:
      eomp && typeof eomp === 'object' && !Array.isArray(eomp)
        ? (eomp as EndOfModulePracticeConfig)
        : null,
    modulePracticeProgress:
      mpp && typeof mpp === 'object' && !Array.isArray(mpp)
        ? (mpp as ModulePracticeProgress)
        : null,
    blocksCompleted: detail.blocks_completed ?? [],
  };
}

function adaptModuleSummary(
  summary: BackendModuleSummary,
  totalModules: number
): Module {
  return {
    id: summary.id,
    title: summary.title,
    description: summary.description ?? '',
    orderIndex: summary.order_index,
    difficulty: estimateDifficulty(summary.order_index, totalModules),
    estMinutes: Math.max(5, summary.blocks_total * 3),
    blocks: [],
    progressStatus: summary.progress_status ?? null,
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
