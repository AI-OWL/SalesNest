import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';
import { cn } from '@/lib/utils';

const noop = () => {};

/**
 * Learner preview of a block inside the admin editor.
 * All editing happens in the form panel (ContentBlockEditor).
 *
 * - `preview`: static freeze (certification / complete / single-screen).
 * - `previewInteractive`: click through multi-step activities; progress APIs stay no-op.
 */
export function BlockPreview({
  block,
  moduleId,
  preview = false,
  previewInteractive = false,
}: {
  block: Block;
  moduleId?: string;
  preview?: boolean;
  previewInteractive?: boolean;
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
        onCorrect={noop}
        onContinue={noop}
        onEnterBuilding={noop}
        variant="admin"
        moduleId={moduleId}
        preview={preview}
        previewInteractive={previewInteractive}
      />
    </div>
  );
}
