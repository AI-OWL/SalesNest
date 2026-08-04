import type { ReactNode } from "react";
import type { Screen } from "./screenFlowTypes";
import { normalizeActivityPayload, activityPayloadHasContent } from "./normalizeActivityPayload";
import { ActivityMissingContent } from "./screens/ActivityMissingContent";
import { PracticeActivityHost } from "./PracticeActivityHost";

export type ActivityCoachHelpers = {
  onComplete: () => void;
  onWrong: () => void;
  onCorrect: () => void;
};

/** Normalize activity payload, attach practice coach, empty-state when needed. */
export function renderActivityScreen<T extends Screen>(
  screen: T,
  onContinue: () => void,
  render: (screen: T, coach: ActivityCoachHelpers) => ReactNode,
  opts?: { variant?: "learner" | "admin"; moduleId?: string },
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
    return <ActivityMissingContent activityType={type} onContinue={onContinue} />;
  }

  const normalized = { ...screen, payload } as T;

  return (
    <PracticeActivityHost
      screen={normalized}
      variant={opts?.variant ?? "learner"}
      moduleId={opts?.moduleId}
      onStepComplete={onContinue}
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
}
