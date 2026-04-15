'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  getCompletedBlocks,
  setBlockCompleted as persistBlockCompleted,
  getCallStatus,
  setCallStatus as persistCallStatus,
  isPipelineModuleComplete,
  type CallStatus,
} from './progressStorage';
import type { Course, Module, Block } from './types';
import { getBlockId } from './types';

/** Learning flow: Read → Quiz → Call. Next module unlocks only when AI Call returns Success. */
export type BlockStage = 'read' | 'quiz' | 'interactive_call' | 'reflection';

const STAGE_ORDER: BlockStage[] = ['read', 'quiz', 'interactive_call', 'reflection'];

function getBlockStage(block: Block): BlockStage {
  return block.type as BlockStage;
}

function getBlocksInStageOrder(module: Module): Block[] {
  const byStage = (a: Block, b: Block) =>
    STAGE_ORDER.indexOf(getBlockStage(a)) - STAGE_ORDER.indexOf(getBlockStage(b));
  return [...module.blocks].sort(byStage);
}

export interface UseHatchProgressResult {
  /** Completed block IDs per module */
  completedBlockIds: (moduleId: string) => Set<string>;
  /** Call status per module: 'success' = next module unlocks */
  callStatus: (moduleId: string) => CallStatus;
  /** True if this module is unlocked (first module always; others when previous module call = success) */
  isModuleUnlocked: (moduleId: string) => boolean;
  /** True if this block is unlocked (previous block in stage order completed, and module unlocked) */
  isBlockUnlocked: (module: Module, block: Block) => boolean;
  /** Mark a block completed (persists and refreshes) */
  markBlockComplete: (moduleId: string, blockId: string, completed: boolean) => void;
  /** Set AI Call status for a module. Use 'success' to unlock the next module and trigger animation. */
  setCallStatus: (moduleId: string, status: CallStatus) => void;
  /** Module ID that just received call success (for unlock animation). Reset after consumption. */
  lastCallSuccessModuleId: string | null;
  /** Call to reset lastCallSuccessModuleId after animation has run */
  consumeCallSuccess: () => void;
  /** Refetch from storage (e.g. after storage event) */
  refresh: () => void;
}

export function useHatchProgress(course: Course): UseHatchProgressResult {
  const [tick, setTick] = useState(0);
  const [lastSuccess, setLastSuccess] = useState<string | null>(null);

  const courseId = course.id;
  const moduleOrder = useMemo(() => course.modules.map((m) => m.id), [course.modules]);
  const moduleById = useMemo(() => new Map(course.modules.map((m) => [m.id, m] as const)), [course.modules]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  const completedBlockIds = useCallback(
    (moduleId: string) => getCompletedBlocks(courseId, moduleId),
    [courseId]
  );

  const callStatus = useCallback(
    (moduleId: string) => getCallStatus(courseId, moduleId),
    [courseId]
  );

  const isModuleUnlocked = useCallback(
    (moduleId: string): boolean => {
      const idx = moduleOrder.indexOf(moduleId);
      if (idx <= 0) return true;
      const prevModuleId = moduleOrder[idx - 1];
      const prev = moduleById.get(prevModuleId);
      if (!prev) return getCallStatus(courseId, prevModuleId) === 'success';
      return isPipelineModuleComplete(courseId, prev);
    },
    [courseId, moduleOrder, moduleById]
  );

  const isBlockUnlocked = useCallback(
    (module: Module, block: Block): boolean => {
      if (!isModuleUnlocked(module.id)) return false;
      const ordered = getBlocksInStageOrder(module);
      const blockIndex = ordered.findIndex((b) => getBlockId(b) === getBlockId(block));
      if (blockIndex <= 0) return true;
      const prevBlockId = getBlockId(ordered[blockIndex - 1]);
      const completed = getCompletedBlocks(courseId, module.id);
      return completed.has(prevBlockId);
    },
    [courseId, isModuleUnlocked]
  );

  const markBlockComplete = useCallback(
    (moduleId: string, blockId: string, completed: boolean) => {
      persistBlockCompleted(courseId, moduleId, blockId, completed);
      setTick((t) => t + 1);
    },
    [courseId]
  );

  const setCallStatus = useCallback(
    (moduleId: string, status: CallStatus) => {
      const prev = getCallStatus(courseId, moduleId);
      persistCallStatus(courseId, moduleId, status);
      setTick((t) => t + 1);
      if (status === 'success' && prev !== 'success') setLastSuccess(moduleId);
    },
    [courseId]
  );

  const consumeCallSuccess = useCallback(() => setLastSuccess(null), []);

  return {
    completedBlockIds,
    callStatus,
    isModuleUnlocked,
    isBlockUnlocked,
    markBlockComplete,
    setCallStatus,
    lastCallSuccessModuleId: lastSuccess,
    consumeCallSuccess,
    refresh,
  };
}
