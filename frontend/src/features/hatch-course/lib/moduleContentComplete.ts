/**
 * Client-side mirror of backend module_has_complete_content:
 * every planned lesson exists and has populated (non-placeholder) content.
 */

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

export function expectedLessonCount(blockFlow?: string[] | null): number {
  if (!Array.isArray(blockFlow)) return 0;
  return blockFlow.filter((b) => Boolean(b)).length;
}

/** True when a lesson payload is empty or only has "being prepared" stub copy. */
export function lessonContentNeedsGeneration(content: unknown): boolean {
  return !blockContentIsPopulated(content);
}

export function moduleHasCompleteLessons(module: {
  block_flow?: string[] | null;
  content_blocks?: Array<{ content?: unknown }> | null;
}): boolean {
  const blocks = module.content_blocks ?? [];
  if (!blocks.length) return false;

  const expected = expectedLessonCount(module.block_flow);
  if (expected > 0 && blocks.length < expected) return false;

  return blocks.every((b) => blockContentIsPopulated(b.content));
}
