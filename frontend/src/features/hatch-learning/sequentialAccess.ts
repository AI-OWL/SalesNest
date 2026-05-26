import type { ContentBlock, ModuleSummary } from '@/features/hatch-learning/api';

export type LessonAccess = 'completed' | 'current' | 'locked';

export function isModuleUnlocked(
  module: ModuleSummary,
  modulesInOrder: ModuleSummary[],
): boolean {
  if (module.is_locked === false) return true;
  if (module.is_locked === true) return false;
  const idx = modulesInOrder.findIndex((m) => m.id === module.id);
  if (idx <= 0) return true;
  return modulesInOrder[idx - 1]?.progress_status === 'completed';
}

export function getLessonAccess(
  block: ContentBlock,
  blocksInOrder: ContentBlock[],
): LessonAccess {
  if (block.is_completed) return 'completed';
  if (block.is_locked === true) return 'locked';
  if (block.is_locked === false) {
    const sorted = sortBlocks(blocksInOrder);
    const firstIncomplete = sorted.find((b) => !b.is_completed);
    return firstIncomplete?.id === block.id ? 'current' : 'locked';
  }
  const sorted = sortBlocks(blocksInOrder);
  const firstIncomplete = sorted.find((b) => !b.is_completed);
  if (!firstIncomplete) return 'completed';
  if (firstIncomplete.id === block.id) return 'current';
  const idx = sorted.findIndex((b) => b.id === block.id);
  const firstIdx = sorted.findIndex((b) => b.id === firstIncomplete.id);
  return idx < firstIdx ? 'completed' : 'locked';
}

export function sortBlocks(blocks: ContentBlock[]): ContentBlock[] {
  return [...blocks].sort((a, b) => a.order_index - b.order_index);
}

export function firstIncompleteBlockId(blocks: ContentBlock[]): string | null {
  const sorted = sortBlocks(blocks);
  return sorted.find((b) => !b.is_completed)?.id ?? null;
}

export function allLessonsComplete(blocks: ContentBlock[]): boolean {
  const sorted = sortBlocks(blocks);
  return sorted.length > 0 && sorted.every((b) => b.is_completed);
}

export function isVoiceTrainingUnlocked(blocks: ContentBlock[]): boolean {
  return allLessonsComplete(blocks);
}

/** First module that is not completed and is unlocked (or first in course). */
export function firstActiveModuleId(modulesInOrder: ModuleSummary[]): string | null {
  const next = modulesInOrder.find(
    (m) => m.progress_status !== 'completed' && isModuleUnlocked(m, modulesInOrder),
  );
  return next?.id ?? modulesInOrder[0]?.id ?? null;
}
