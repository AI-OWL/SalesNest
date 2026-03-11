/**
 * Builds the screen flow for a module.
 * Uses mock flows for demo modules (mod-product, mod-icp, etc.); otherwise uses module.blocks from API.
 */
import type { Module } from "../types";
import type { ModuleFlowConfig } from "./screenFlowTypes";
import { getFlowForModule } from "./screenFlowMockData";

export function useModuleFlow(module: Module): ModuleFlowConfig {
  const mockFlow = getFlowForModule(module.id);
  if (mockFlow) return mockFlow;
  return {
    moduleId: module.id,
    screens: module.blocks,
  };
}
