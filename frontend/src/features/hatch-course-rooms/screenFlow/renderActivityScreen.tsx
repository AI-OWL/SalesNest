import type { ReactNode } from "react";
import type { Screen } from "./screenFlowTypes";
import { normalizeActivityPayload, activityPayloadHasContent } from "./normalizeActivityPayload";
import { ActivityMissingContent } from "./screens/ActivityMissingContent";

/** Normalize activity payload and show a friendly empty state when content is missing. */
export function renderActivityScreen<T extends Screen>(
  screen: T,
  onContinue: () => void,
  render: (screen: T) => ReactNode,
): ReactNode {
  const type = screen.type;
  if (!type.startsWith("activity_")) {
    return render(screen);
  }

  const payload = normalizeActivityPayload(type, screen.payload ?? {});
  if (!activityPayloadHasContent(type, payload)) {
    return <ActivityMissingContent activityType={type} onContinue={onContinue} />;
  }

  return render({ ...screen, payload } as T);
}
