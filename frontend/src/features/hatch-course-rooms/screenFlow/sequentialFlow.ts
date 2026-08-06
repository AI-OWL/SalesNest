import type { Screen } from './screenFlowTypes';

const ASSESSMENT_TYPES = new Set(['module_assessment', 'module_assessment_report']);

/** Block UUIDs in curriculum order (content blocks only). */
export function orderedBlockIdsFromScreens(screens: Screen[]): string[] {
  return screens
    .filter((s) => !ASSESSMENT_TYPES.has(s.type) && s.type !== 'complete')
    .map((s) => s.id);
}

/**
 * True when this screen id (or its parent read block) is marked complete.
 * Expanded read parts use `${parent}__part_N` ids.
 */
export function isScreenCompleted(
  screenId: string,
  completedBlockIds: Set<string>,
): boolean {
  if (completedBlockIds.has(screenId)) return true;
  const sep = '__part_';
  const idx = screenId.lastIndexOf(sep);
  if (idx > 0) {
    const parentId = screenId.slice(0, idx);
    if (completedBlockIds.has(parentId)) return true;
  }
  return false;
}

export function completedIdSet(ids: string[] | undefined): Set<string> {
  return new Set(ids ?? []);
}

/**
 * Highest screen index the learner may open (sequential content blocks, then voice when done).
 */
export function maxAccessibleScreenIndex(
  screens: Screen[],
  completedBlockIds: Set<string>,
  opts?: { voiceFocus?: boolean },
): number {
  if (!screens.length) return 0;

  const blockIds = orderedBlockIdsFromScreens(screens);
  const firstIncompleteIdx = blockIds.findIndex((id) => !isScreenCompleted(id, completedBlockIds));

  if (firstIncompleteIdx === -1) {
    if (opts?.voiceFocus) {
      const assessment = screens.findIndex((s) => s.type === 'module_assessment');
      if (assessment >= 0) return assessment;
    }
    return screens.length - 1;
  }

  const targetId = blockIds[firstIncompleteIdx];
  const screenIdx = screens.findIndex((s) => s.id === targetId);
  if (screenIdx >= 0) return screenIdx;

  return Math.min(firstIncompleteIdx, screens.length - 1);
}

export function clampFlowIndex(
  requestedIndex: number,
  screens: Screen[],
  completedBlockIds: Set<string>,
  opts?: { voiceFocus?: boolean },
): number {
  const max = maxAccessibleScreenIndex(screens, completedBlockIds, opts);
  return Math.min(Math.max(0, requestedIndex), max);
}

export function resolveSequentialInitialIndex(
  moduleId: string,
  screens: Screen[],
  completedBlockIds: Set<string>,
  initialNavigation?: { blockId?: string; focus?: string } | null,
): number {
  const voiceFocus = initialNavigation?.focus === 'voice' || initialNavigation?.focus === 'milestone';
  const blockIds = orderedBlockIdsFromScreens(screens);

  if (initialNavigation?.blockId) {
    const blockIdx = blockIds.indexOf(initialNavigation.blockId);
    if (blockIdx >= 0) {
      const screenIdx = screens.findIndex((s) => s.id === initialNavigation.blockId);
      if (screenIdx >= 0) {
        return clampFlowIndex(screenIdx, screens, completedBlockIds, { voiceFocus });
      }
    }
  }

  if (voiceFocus) {
    if (!blockIds.every((id) => isScreenCompleted(id, completedBlockIds))) {
      return maxAccessibleScreenIndex(screens, completedBlockIds);
    }
    const assessment = screens.findIndex((s) => s.type === 'module_assessment');
    if (assessment >= 0) return assessment;
  }

  return maxAccessibleScreenIndex(screens, completedBlockIds, { voiceFocus });
}

export function isContentScreenId(screenId: string, screens: Screen[]): boolean {
  return orderedBlockIdsFromScreens(screens).includes(screenId);
}
