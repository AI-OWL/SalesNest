import type { ReactNode } from "react";
import type { Screen } from "./screenFlowTypes";
import { normalizeActivityPayload, activityPayloadHasContent } from "./normalizeActivityPayload";
import { ActivityMissingContent } from "./screens/ActivityMissingContent";
import { PracticeActivityHost } from "./PracticeActivityHost";
import { lessonContentNeedsGeneration } from "@/features/hatch-course/lib/moduleContentComplete";
import { PendingLessonGenerateCard } from "./PendingLessonGenerateCard";
import { parentBlockIdOfScreen } from "./expandReadLessons";

export type ActivityCoachHelpers = {
  onComplete: (passed?: boolean) => void;
  onWrong: (choice?: string) => void;
  onCorrect: (choice?: string) => void;
};

/** Normalize activity payload, attach practice coach, empty-state when needed. */
export function renderActivityScreen<T extends Screen>(
  screen: T,
  onContinue: () => void,
  render: (screen: T, coach: ActivityCoachHelpers) => ReactNode,
  opts?: {
    variant?: "learner" | "admin";
    moduleId?: string;
    courseId?: string | null;
    onLessonContentGenerated?: () => void | Promise<void>;
    reviewLocked?: boolean;
  },
): ReactNode {
  const type = screen.type;
  if (!type.startsWith("activity_")) {
    return render(screen, {
      onComplete: onContinue,
      onWrong: () => undefined,
      onCorrect: () => undefined,
    });
  }

  const payload = normalizeActivityPayload(type, screen.payload ?? {});
  if (!activityPayloadHasContent(type, payload)) {
    return (
      <ActivityMissingContent
        activityType={type}
        onContinue={onContinue}
        courseId={opts?.courseId}
        moduleId={opts?.moduleId}
        blockId={parentBlockIdOfScreen(screen) ?? screen.id}
        onLessonContentGenerated={opts?.onLessonContentGenerated}
        showGenerateButton
      />
    );
  }

  const normalized = { ...screen, payload } as T;
  const needsGen = lessonContentNeedsGeneration(payload);

  const body = (
    <PracticeActivityHost
      screen={normalized}
      variant={opts?.variant ?? "learner"}
      moduleId={opts?.moduleId}
      onStepComplete={onContinue}
      reviewLocked={opts?.reviewLocked}
    >
      {(coach) =>
        render(normalized, {
          onComplete: coach.onComplete,
          onWrong: coach.onWrong ?? (() => undefined),
          onCorrect: coach.onCorrect ?? (() => undefined),
        })
      }
    </PracticeActivityHost>
  );

  if (!needsGen) return body;

  return (
    <div className="relative w-full">
      {body}
      <div className="mx-auto w-full max-w-[var(--lesson-content-max,640px)] px-6 pb-8 sm:px-10 lg:px-12">
        <PendingLessonGenerateCard
          courseId={opts?.courseId}
          moduleId={opts?.moduleId}
          blockId={parentBlockIdOfScreen(screen) ?? screen.id}
          onGenerated={opts?.onLessonContentGenerated}
          showGenerateButton
        />
      </div>
    </div>
  );
}
