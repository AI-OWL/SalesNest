/**
 * Hook that provides the screen flow for a module.
 * Used by ModuleRoom to render ScreenFlowRenderer.
 *
 * Replace this implementation (or add useModuleFlowFromAI / useModuleFlowFromAPI)
 * to connect AI generation or real API: return ModuleFlowConfig with the same
 * shape (moduleId + screens: Screen[]). Each screen needs type, id, and payload
 * per screenFlowTypes.ts. Payload optional fields have fallbacks in the UI.
 */
import { useMemo } from "react";
import { getFlowForModule } from "./screenFlowMockData";
import type { ModuleFlowConfig } from "./screenFlowTypes";

export function useModuleFlow(moduleId: string): ModuleFlowConfig | null {
  return useMemo(() => getFlowForModule(moduleId), [moduleId]);
}
