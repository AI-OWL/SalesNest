import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';
import type { LessonFooterNavHandlers } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes';

const noop = () => {};

/**
 * Learner preview of a block inside the admin editor / library review.
 * All editing happens in the form panel (ContentBlockEditor).
 *
 * - `preview`: static freeze (certification / complete / single-screen).
 * - `previewInteractive`: click through multi-step activities; progress APIs stay no-op.
 *
 * Do not put overflow-y-auto / overscroll-contain here — parent shells own scrolling.
 * Nested overflow traps wheel events and makes course admin pages feel stuck.
 */
export function BlockPreview({
  block,
  moduleId,
  courseId,
  preview = false,
  previewInteractive = false,
  onLessonContentGenerated,
  onRegisterTutorNav,
  moduleTitle = null,
}: {
  block: Block;
  moduleId?: string;
  courseId?: string | null;
  moduleTitle?: string | null;
  preview?: boolean;
  previewInteractive?: boolean;
  onLessonContentGenerated?: () => void | Promise<void>;
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void;
}) {
  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col text-foreground">
      <ScreenContent
        screen={block}
        onStepComplete={noop}
        onWrong={noop}
        onCorrect={noop}
        onContinue={noop}
        onEnterBuilding={noop}
        variant="admin"
        moduleId={moduleId}
        courseId={courseId}
        moduleTitle={moduleTitle}
        onLessonContentGenerated={onLessonContentGenerated}
        onRegisterTutorNav={onRegisterTutorNav}
        preview={preview}
        previewInteractive={previewInteractive}
      />
    </div>
  );
}
