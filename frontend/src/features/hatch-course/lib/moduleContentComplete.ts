/**
 * Client-side mirror of backend module_has_complete_content:
 * every planned lesson exists and has populated (non-placeholder) content.
 */

import { buildExpandedVisibleLessons } from '@/lib/curriculum/expandedVisibleLessons';
import { newHireBlockFlowForOrderIndex } from '@/lib/library/newHireModuleBlockFlow';
import { extractLessonSections } from '@/lib/library/libraryCurriculumContent';
import { blockContentRecord } from '@/lib/hatch/normalizeBlockContent';
import { normalizeReadPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeReadPayload';
import { resolveTutorReadSections } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';

/** Pipeline slots filled async after lesson text — do not block "content ready". */
const ASYNC_PIPELINE_BLOCK_TYPES = new Set(['lesson_video']);

function textIsPlaceholder(text: string): boolean {
  const low = text.trim().toLowerCase();
  if (!low) return true;
  if (low.includes('is being prepared')) return true;
  if (low.includes('content for this lesson') && low.includes('prepared')) return true;
  return false;
}

/** Headline-only shells (matches lesson editor “Content missing” / being prepared). */
const TITLE_ONLY_SHELL_KEYS = new Set([
  'title',
  'subtitle',
  'heading',
  'label',
  'name',
  'topic',
]);

/** Admin / hatch metadata — not learner-visible lesson body. */
const CONTENT_META_KEYS = new Set([
  'library_admin_context',
  'library_hatch_notes',
  'postReadCheck',
]);

function blockContentIsPopulated(content: unknown): boolean {
  if (content == null) return false;
  if (typeof content === 'string') {
    return Boolean(content.trim()) && !textIsPlaceholder(content);
  }
  if (Array.isArray(content)) return content.some(blockContentIsPopulated);
  if (typeof content !== 'object') return true;

  const entries = Object.entries(content as Record<string, unknown>).filter(
    ([k]) => !k.startsWith('__') && !CONTENT_META_KEYS.has(k),
  );
  if (!entries.length) return false;

  const nonTitleEntries = entries.filter(([k]) => !TITLE_ONLY_SHELL_KEYS.has(k));
  if (nonTitleEntries.length) {
    return nonTitleEntries.some(([, value]) => blockContentIsPopulated(value));
  }

  return false;
}

function isAsyncPipelineBlockType(blockType: unknown): boolean {
  return ASYNC_PIPELINE_BLOCK_TYPES.has(String(blockType ?? '').trim().toLowerCase());
}

export function expectedLessonCount(blockFlow?: string[] | null): number {
  if (!Array.isArray(blockFlow)) return 0;
  return blockFlow.filter(
    (b) => Boolean(b) && !ASYNC_PIPELINE_BLOCK_TYPES.has(String(b).trim().toLowerCase()),
  ).length;
}

/** True when a lesson payload is empty or only has "being prepared" stub copy. */
export function lessonContentNeedsGeneration(content: unknown): boolean {
  return !blockContentIsPopulated(content);
}

/** DB modules may use 0-based order_index; Sales Ramp specs are 1–13. */
function salesRampOrderIndex(orderIndex: number | undefined): number | null {
  if (typeof orderIndex !== 'number' || !Number.isFinite(orderIndex)) return null;
  if (orderIndex >= 1 && orderIndex <= 13) return orderIndex;
  if (orderIndex >= 0 && orderIndex <= 12) return orderIndex + 1;
  return null;
}

function tutorLessonSectionsNeedGeneration(content: unknown): boolean {
  const raw = blockContentRecord(content);
  if (raw.__tutorLessonLocked !== true) return false;
  const sections = raw.__tutorLessonSections;
  if (!Array.isArray(sections) || sections.length === 0) return true;
  let sawText = false;
  for (const sec of sections) {
    if (!sec || typeof sec !== 'object') continue;
    const moments = (sec as { moments?: unknown }).moments;
    if (!Array.isArray(moments)) continue;
    for (const m of moments) {
      if (!m || typeof m !== 'object') continue;
      const text = String((m as { text?: string }).text ?? '').trim();
      if (!text) continue;
      sawText = true;
      if (!textIsPlaceholder(text)) return false;
    }
  }
  return sawText;
}

function isTutorReadBlockType(blockType: string): boolean {
  const t = blockType.trim().toLowerCase();
  return t === 'intro' || t.startsWith('read_');
}

/** Same bar as TutorReadShell “Content missing” (sections/moments after normalize). */
function tutorReadLessonNeedsGeneration(
  content: unknown,
  blockType: string,
  blockTitle?: string | null,
): boolean {
  if (!isTutorReadBlockType(blockType)) return false;
  if (tutorLessonSectionsNeedGeneration(content)) return true;
  const raw = blockContentRecord(content);
  if (!Object.keys(raw).length) return true;
  try {
    const payload = normalizeReadPayload(blockType, content, { blockTitle });
    const { sections } = resolveTutorReadSections(payload, raw, blockTitle);
    const texts = sections.flatMap((s) =>
      (s.moments ?? []).map((m) => String(m.text ?? '').trim()).filter(Boolean),
    );
    const hasPair = sections.some(
      (s) => Boolean(s.goodBad?.good?.trim()) || Boolean(s.goodBad?.bad?.trim()),
    );
    if (!texts.length && !hasPair) return true;
    return texts.some((t) => textIsPlaceholder(t));
  } catch {
    return lessonContentNeedsGeneration(content);
  }
}

function readTopicShellNeedsGeneration(content: unknown): boolean {
  const raw = blockContentRecord(content);
  const topic = String(raw.topic ?? '').trim();
  if (!topic) return false;
  const moments = raw.moments;
  if (!Array.isArray(moments) || moments.length === 0) return true;
  const texts = moments
    .map((m) =>
      m && typeof m === 'object' ? String((m as { text?: string }).text ?? '').trim() : '',
    )
    .filter(Boolean);
  if (!texts.length) return true;
  return texts.every((t) => textIsPlaceholder(t));
}

/**
 * Same bar as the lesson preview “Content missing” / Generate this lesson card.
 */
export type CurriculumLessonBlockShape = {
  id?: string;
  block_type?: string;
  content?: unknown;
  title?: string | null;
  order_index?: number;
};

/** One curriculum block or expanded outline lesson — matches lesson editor empty state. */
export function curriculumBlockNeedsLessonGeneration(
  block: CurriculumLessonBlockShape,
): boolean {
  const blockType = String(block.block_type ?? '');
  if (isAsyncPipelineBlockType(blockType)) return false;
  const blockTitle = block.title ?? null;
  if (isTutorReadBlockType(blockType)) {
    return tutorReadLessonNeedsGeneration(block.content, blockType, blockTitle);
  }
  const record = blockContentRecord(block.content);
  const hasPayload = Object.keys(record).some(
    (k) => !k.startsWith('__') && !CONTENT_META_KEYS.has(k),
  );
  if (!hasPayload && String(blockTitle ?? '').trim()) return true;
  return pedagogicalBlockNeedsLessonGeneration(block.content, blockType);
}

export function pedagogicalBlockNeedsLessonGeneration(
  content: unknown,
  blockType: string,
  blockTitle?: string | null,
): boolean {
  if (tutorReadLessonNeedsGeneration(content, blockType, blockTitle)) return true;
  if (tutorLessonSectionsNeedGeneration(content)) return true;
  if (readTopicShellNeedsGeneration(content)) return true;
  if (lessonContentNeedsGeneration(content)) return true;
  const sections = extractLessonSections(content, blockType);
  if (!sections.length) return true;
  const stubCallout =
    sections.length === 1 &&
    sections[0]?.type === 'callout' &&
    (sections[0].text?.includes('No lesson body') ||
      sections[0].text?.toLowerCase().includes('empty') ||
      /being prepared/i.test(sections[0].text ?? ''));
  if (stubCallout) return true;
  const texts: string[] = [];
  for (const s of sections) {
    if (s.title?.trim()) texts.push(s.title.trim());
    if (s.text?.trim()) texts.push(s.text.trim());
    if (s.items?.length) texts.push(...s.items.map((x) => x.trim()).filter(Boolean));
  }
  if (texts.length > 0 && texts.every((t) => textIsPlaceholder(t))) return true;
  return false;
}

export type ModuleLessonCompletenessContext = {
  libraryAudience?: string | null;
};

function resolveBlockFlow(
  module: HatchModuleContentShape,
  ctx?: ModuleLessonCompletenessContext,
): string[] | null {
  const flow = module.block_flow;
  if (Array.isArray(flow) && flow.length) {
    return flow.filter((b) => Boolean(b));
  }
  const meta = module.module_metadata;
  if (meta && typeof meta === 'object') {
    for (const key of ['content_types', 'default_content_types', 'block_flow'] as const) {
      const raw = meta[key];
      if (Array.isArray(raw) && raw.length) {
        return raw.map((x) => String(x)).filter(Boolean);
      }
    }
  }
  const rampOrder = salesRampOrderIndex(module.order_index);
  if (rampOrder != null) {
    const ramp = newHireBlockFlowForOrderIndex(rampOrder);
    if (ramp?.length) return ramp;
  }
  return null;
}

function pedagogicalBlocksForOutline(module: HatchModuleContentShape) {
  return (module.content_blocks ?? []).filter(
    (b) => b?.id && b.block_type && !isAsyncPipelineBlockType(b.block_type),
  );
}

function expandedOutlineLessons(module: HatchModuleContentShape) {
  const blocks = pedagogicalBlocksForOutline(module);
  return buildExpandedVisibleLessons(
    blocks.map((b) => ({
      id: String(b.id),
      block_type: String(b.block_type),
      order_index: b.order_index ?? 0,
      title: b.title ?? null,
      content: b.content,
    })),
  );
}

/** Lessons in this module that still show “Content missing” / Generate in the editor. */
export function countLessonsNeedingContentInModule(
  module: HatchModuleContentShape,
): number {
  const blocks = pedagogicalBlocksForOutline(module);
  if (!blocks.length) return 0;
  const outline = expandedOutlineLessons(module);
  if (!outline.length) {
    return blocks.filter((b) => curriculumBlockNeedsLessonGeneration(b)).length;
  }
  const blockById = new Map(blocks.map((b) => [String(b.id), b] as const));
  return outline.filter((lesson) => {
    if (
      curriculumBlockNeedsLessonGeneration({
        id: lesson.id,
        block_type: lesson.block_type,
        content: lesson.content,
        title: lesson.title,
      })
    ) {
      return true;
    }
    const parent = blockById.get(lesson.parentBlockId);
    return parent ? curriculumBlockNeedsLessonGeneration(parent) : false;
  }).length;
}

function pedagogicalRows(module: HatchModuleContentShape) {
  return (module.content_blocks ?? []).filter(
    (b) => !isAsyncPipelineBlockType(b.block_type),
  );
}

export type HatchModuleContentShape = {
  status?: string | null;
  dna_stale?: boolean | null;
  block_flow?: string[] | null;
  module_metadata?: Record<string, unknown> | null;
  order_index?: number;
  /** Set by GET /api/hatch/courses/:id — same rules as library `incomplete_module_count`. */
  needs_lessons?: boolean | null;
  content_blocks?: Array<{
    id?: string;
    block_type?: string;
    content?: unknown;
    order_index?: number;
    title?: string | null;
  }> | null;
};

/**
 * Mirror backend `module_blocks_have_complete_content` so library list
 * (`incomplete_module_count`) and course detail module rows stay in sync.
 */
export function moduleHasCompleteLessons(
  module: HatchModuleContentShape,
  ctx?: ModuleLessonCompletenessContext,
): boolean {
  const flow = resolveBlockFlow(module, ctx);
  const expected = expectedLessonCount(flow);

  const rows = pedagogicalRows(module);

  if (expected === 0) {
    if (!rows.length) return false;
    return rows.every((b) => !curriculumBlockNeedsLessonGeneration(b));
  }

  if (rows.length < expected) return false;

  const planned = (flow ?? []).filter(
    (b) => Boolean(b) && !isAsyncPipelineBlockType(b),
  );
  if (!planned.length) return false;

  const sorted = [...rows].sort(
    (a, b) => (a.order_index ?? 10 ** 9) - (b.order_index ?? 10 ** 9),
  );
  if (sorted.length < planned.length) return false;

  for (let i = 0; i < planned.length; i++) {
    const row = sorted[i];
    const bt = row?.block_type ?? planned[i] ?? '';
    if (
      curriculumBlockNeedsLessonGeneration({
        content: row?.content,
        block_type: String(bt),
        title: row?.title,
      })
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Same rules as library course card `incomplete_module_count` (per module).
 * Computed from hydrated blocks + Sales Ramp flow (by order_index when needed).
 */
function moduleNeedsLessonsFromPayload(
  module: HatchModuleContentShape,
  ctx?: ModuleLessonCompletenessContext,
): boolean {
  const rows = pedagogicalRows(module);
  if (!rows.length) return true;

  if (countLessonsNeedingContentInModule(module) > 0) return true;

  if (rows.some((b) => curriculumBlockNeedsLessonGeneration(b))) return true;

  const flow = resolveBlockFlow(module, ctx);
  if (flow?.length && !moduleHasCompleteLessons(module, ctx)) return true;

  return false;
}

/**
 * Same rules as library course card `incomplete_module_count` (per module).
 */
export function moduleNeedsLessons(
  module: HatchModuleContentShape,
  ctx?: ModuleLessonCompletenessContext,
): boolean {
  if (module.needs_lessons === true) return true;
  return moduleNeedsLessonsFromPayload(module, ctx);
}

/** True when any module is missing lesson content. */
export function courseHasMissingLessons(
  modules: HatchModuleContentShape[] | null | undefined,
): boolean {
  const list = modules ?? [];
  if (!list.length) return true;
  return list.some((m) => !moduleHasCompleteLessons(m));
}

export function countModulesNeedingLessons(
  modules: HatchModuleContentShape[] | null | undefined,
  ctx?: ModuleLessonCompletenessContext,
): number {
  return (modules ?? []).filter((m) => moduleNeedsLessons(m, ctx)).length;
}

export type HatchModuleEditorialLabel = {
  label: string;
  /** Tailwind-ish token hint for dots / chips */
  tone: 'needs' | 'ready' | 'draft' | 'refresh';
};

/**
 * Admin-facing module status label. Prefer "Needs lessons" over Draft
 * whenever any lesson content is missing.
 */
export function hatchModuleEditorialLabel(
  module: HatchModuleContentShape,
  ctx?: ModuleLessonCompletenessContext,
): HatchModuleEditorialLabel {
  if (moduleNeedsLessons(module, ctx)) {
    return { label: 'Needs lessons', tone: 'needs' };
  }
  if ((module.status ?? '').toLowerCase() === 'ready') {
    return { label: 'Ready', tone: 'ready' };
  }
  return { label: 'Draft', tone: 'draft' };
}

/** Course-level pill when draft + incomplete content. */
export function hatchCourseEditorialStatusLabel(opts: {
  status: string | null | undefined;
  modules?: HatchModuleContentShape[] | null;
  /** When modules aren't loaded (library grid), use API count if present. */
  incompleteModuleCount?: number | null;
}): { label: string; tone: 'live' | 'archived' | 'needs' | 'draft' } {
  const s = (opts.status ?? 'draft').toLowerCase();
  if (s === 'published') return { label: 'Live', tone: 'live' };
  if (s === 'archived') return { label: 'Archived', tone: 'archived' };

  const incompleteFromModules =
    opts.modules != null ? countModulesNeedingLessons(opts.modules) : null;
  const incomplete =
    incompleteFromModules ??
    (typeof opts.incompleteModuleCount === 'number' ? opts.incompleteModuleCount : 0);

  if (incomplete > 0 || (opts.modules != null && (opts.modules?.length ?? 0) === 0)) {
    return { label: 'Needs lessons', tone: 'needs' };
  }
  return { label: 'Draft', tone: 'draft' };
}
