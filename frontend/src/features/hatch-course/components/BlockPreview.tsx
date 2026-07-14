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
        'min-h-0 overscroll-contain',
        (isIntro || isRead) && 'overflow-y-auto',
        !isIntro && !isRead && 'overflow-visible',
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
