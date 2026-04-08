import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';

const noop = () => {};

/**
 * Read-only learner preview of a block inside the admin editor.
 * All editing happens in the form panel below (ContentBlockEditor).
 */
export function BlockPreview({ block }: { block: Block }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
      <ScreenContent screen={block} onStepComplete={noop} onWrong={noop} variant="admin" />
    </div>
  );
}
