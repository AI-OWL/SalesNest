/** Display-only: omit legacy lesson_video blocks without deleting DB rows. */

export function isLessonVideoBlockType(blockType: string | null | undefined): boolean {
  return (blockType || '').trim().toLowerCase() === 'lesson_video';
}

export function filterLessonVideoBlocks<T extends { block_type?: string | null }>(blocks: T[]): T[] {
  return blocks.filter((b) => !isLessonVideoBlockType(b.block_type));
}

/** Map a deep-linked block id to the next visible lesson when the target is lesson_video. */
export function resolveVisibleLessonBlockId<T extends { id: string; block_type: string }>(
  allBlocksSorted: T[],
  targetBlockId: string | null | undefined,
): string | null {
  const visible = filterLessonVideoBlocks(allBlocksSorted);
  if (visible.length === 0) return null;
  if (!targetBlockId) return visible[0]!.id;
  if (visible.some((b) => b.id === targetBlockId)) return targetBlockId;

  const fullIdx = allBlocksSorted.findIndex((b) => b.id === targetBlockId);
  if (fullIdx < 0) return visible[0]!.id;

  for (let i = fullIdx; i < allBlocksSorted.length; i++) {
    const block = allBlocksSorted[i]!;
    if (!isLessonVideoBlockType(block.block_type)) return block.id;
  }
  for (let i = fullIdx - 1; i >= 0; i--) {
    const block = allBlocksSorted[i]!;
    if (!isLessonVideoBlockType(block.block_type)) return block.id;
  }
  return visible[0]!.id;
}
