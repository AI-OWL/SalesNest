import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';
import { cn } from '@/lib/utils';

const noop = () => {};

/**
 * Read-only learner preview of a block inside the admin editor.
 * All editing happens in the form panel below (ContentBlockEditor).
 */
export function BlockPreview({
  block,
  moduleId,
  preview = false,
}: {
  block: Block;
  moduleId?: string;
  preview?: boolean;
}) {
  const isIntro = block.type === 'intro';
  const isRead = block.type === 'read' || block.type.startsWith('read_');
  return (
    <div
      className={cn(
        isIntro && 'min-h-0 overflow-y-auto overscroll-contain',
        isRead && 'max-h-[min(70vh,640px)] overflow-y-auto overscroll-contain rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]',
        !isIntro && !isRead && 'overflow-visible rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]',
      )}
    >
      <ScreenContent
        screen={block}
        onStepComplete={noop}
        onWrong={noop}
        variant="admin"
        moduleId={moduleId}
        preview={preview}
      />
    </div>
  );
}
