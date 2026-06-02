import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';
import { cn } from '@/lib/utils';

const noop = () => {};

/**
 * Read-only learner preview of a block inside the admin editor.
 * All editing happens in the form panel below (ContentBlockEditor).
 */
export function BlockPreview({ block }: { block: Block }) {
  const isIntro = block.type === 'intro';
  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg bg-[color:var(--s2)]/60',
        isIntro && 'min-h-[min(480px,65dvh)]',
      )}
    >
      <ScreenContent screen={block} onStepComplete={noop} onWrong={noop} variant="admin" />
    </div>
  );
}
