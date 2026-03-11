import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';

const noop = () => {};

/** Preview a block using the new screen UI (ScreenContent). */
export function BlockPreview({ block }: { block: Block }) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <ScreenContent screen={block} onStepComplete={noop} onWrong={noop} />
    </div>
  );
}
