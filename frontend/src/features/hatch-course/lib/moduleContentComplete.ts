/**
 * Client-side mirror of backend module_has_complete_content:
 * every planned lesson exists and has populated (non-placeholder) content.
 */

/** Pipeline slots filled async after lesson text — do not block "content ready". */
const ASYNC_PIPELINE_BLOCK_TYPES = new Set(['lesson_video']);

function textIsPlaceholder(text: string): boolean {
  const low = text.trim().toLowerCase();
  if (!low) return true;
  if (low.includes('is being prepared')) return true;
  if (low.includes('content for this lesson') && low.includes('prepared')) return true;
  return false;
}

const BODY_KEYS = new Set([
  'moments',
  'sections',
  'reading_sections',
  'lesson_content',
  'body',
  'text',
  'cards',
  'columns',
  'learningContentItems',
  'items',
  'question',
  'options',
  'prompt',
  'sentence',
  'instruction',
  'instructions',
  'scenarios',
  'lines',
  'fields',
  'stem',
  'goodExample',
  'good_example',
  'badExample',
  'bad_example',
]);

function blockContentIsPopulated(content: unknown): boolean {
  if (content == null) return false;
  if (typeof content === 'string') {
    return Boolean(content.trim()) && !textIsPlaceholder(content);
  }
  if (Array.isArray(content)) return content.some(blockContentIsPopulated);
  if (typeof content !== 'object') return true;

  const entries = Object.entries(content as Record<string, unknown>).filter(
    ([k]) => !k.startsWith('__'),
  );
  if (!entries.length) return false;

  const bodyEntries = entries.filter(([k]) => BODY_KEYS.has(k));
  if (bodyEntries.length) {
    return bodyEntries.some(([, value]) => blockContentIsPopulated(value));
  }

  for (const [, value] of entries) {
    if (typeof value === 'string') {
      if (value.trim() && !textIsPlaceholder(value)) return true;
      continue;
    }
    if (Array.isArray(value) || (value && typeof value === 'object')) {
      if (blockContentIsPopulated(value)) return true;
    } else if (value != null && value !== '') {
      return true;
    }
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

export type HatchModuleContentShape = {
  status?: string | null;
  dna_stale?: boolean | null;
  block_flow?: string[] | null;
  content_blocks?: Array<{ block_type?: string; content?: unknown }> | null;
};

export function moduleHasCompleteLessons(module: HatchModuleContentShape): boolean {
  const blocks = (module.content_blocks ?? []).filter(
    (b) => !isAsyncPipelineBlockType(b.block_type),
  );
  if (!blocks.length) return false;

  const expected = expectedLessonCount(module.block_flow);
  if (expected > 0 && blocks.length < expected) return false;

  return blocks.every((b) => blockContentIsPopulated(b.content));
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
): number {
  return (modules ?? []).filter((m) => !moduleHasCompleteLessons(m)).length;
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
): HatchModuleEditorialLabel {
  if (!moduleHasCompleteLessons(module)) {
    return { label: 'Needs lessons', tone: 'needs' };
  }
  if (module.dna_stale) {
    return { label: 'Needs refresh', tone: 'refresh' };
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
