"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { GraduationCap, TreePine } from "lucide-react";
import { useHatchLearnTheme } from "@/app/hatch/learn/HatchLearnThemeContext";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { BlockRenderer } from "./blocks";
import {
  getCompletedBlocks,
  getModuleProgress,
  setBlockCompleted,
  setCallStatus,
} from "../progressStorage";
import {
  getSkillsForModule,
  getImprovementLine,
  SKILL_CONFIG,
} from "../skills";
import { getBlockId, type Module } from "../types";
import {
  buildOrderedBlocks,
  getLockedIndices,
  getSafeIndex,
  getNextPhaseAfterComplete,
  initialPhaseFlowState,
  type PhaseFlowState,
} from "../phaseFlow";
import { useModuleFlow, ScreenFlowRenderer } from "../screenFlow";

export interface ModuleRoomProps {
  courseId: string;
  module: Module;
  onBack: () => void;
  onCompleteModule?: (completedModuleId: string) => void;
  onViewSkillTree?: () => void;
  /** When true, use 5-phase flow with shared state and progressive reveal. */
  usePhaseFlow?: boolean;
}

export function ModuleRoom({
  courseId,
  module,
  onBack,
  onCompleteModule,
  onViewSkillTree,
  usePhaseFlow = false,
}: ModuleRoomProps) {
  const { darkMode, setHideNav } = useHatchLearnTheme();
  const [completedBlockIds, setCompletedBlockIds] = useState<Set<string>>(
    new Set(),
  );
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);

  const [phaseFlowState, setPhaseFlowState] =
    useState<PhaseFlowState>(initialPhaseFlowState);

  useEffect(() => {
    setCompletedBlockIds(getCompletedBlocks(courseId, module.id));
  }, [courseId, module.id]);

  const orderedBlocks = useMemo(
    () => (usePhaseFlow ? buildOrderedBlocks(module.blocks) : module.blocks),
    [usePhaseFlow, module.blocks],
  );
  const lockedIndices = useMemo(
    () =>
      usePhaseFlow
        ? getLockedIndices(
            orderedBlocks,
            phaseFlowState.currentPhase,
            completedBlockIds,
          )
        : new Set<number>(),
    [
      usePhaseFlow,
      orderedBlocks,
      phaseFlowState.currentPhase,
      completedBlockIds,
    ],
  );
  const safeIndex = useMemo(() => {
    if (usePhaseFlow) {
      return getSafeIndex(orderedBlocks, completedBlockIds, lockedIndices);
    }
    const idx = orderedBlocks.findIndex((b) => !completedBlockIds.has(getBlockId(b)));
    return idx >= 0 ? idx : Math.max(0, orderedBlocks.length - 1);
  }, [usePhaseFlow, orderedBlocks, completedBlockIds, lockedIndices]);

  const blockCount = usePhaseFlow ? orderedBlocks.length : module.blocks.length;
  const progress = getModuleProgress(courseId, module.id, blockCount);

  const skillsEarnedInMission = useMemo(
    () => getSkillsForModule(module.id, module.title),
    [module.id, module.title],
  );
  const improvementLine = getImprovementLine(skillsEarnedInMission);

  const handleBlockComplete = useCallback(
    (blockId: string) => {
      setBlockCompleted(courseId, module.id, blockId, true);
      setCompletedBlockIds((prev) => {
        const next = new Set(prev).add(blockId);
        const total = usePhaseFlow ? orderedBlocks.length : module.blocks.length;
        if (total > 0 && next.size >= total) {
          setShowCompleteDialog(true);
        }
        return next;
      });
      if (usePhaseFlow) {
        const idx = orderedBlocks.findIndex((b) => getBlockId(b) === blockId);
        if (idx >= 0) {
          const nextPhase = getNextPhaseAfterComplete(idx);
          if (nextPhase !== null) {
            setPhaseFlowState((s) => ({ ...s, currentPhase: nextPhase }));
          }
          if (idx === orderedBlocks.length - 1) {
            setShowCompleteDialog(true);
          }
        }
      }
    },
    [
      courseId,
      module.id,
      module.blocks.length,
      usePhaseFlow,
      orderedBlocks,
    ],
  );

  const phaseFlowActions = useMemo(
    () => ({
      setColdAttempt: (v: string) =>
        setPhaseFlowState((s) => ({ ...s, coldAttempt: v })),
      setColdScore: (v: number) =>
        setPhaseFlowState((s) => ({ ...s, coldScore: v })),
      setCallQuality: (v: PhaseFlowState["callQuality"]) =>
        setPhaseFlowState((s) => ({ ...s, callQuality: v })),
      setGamePlanLines: (v: PhaseFlowState["gamePlanLines"]) =>
        setPhaseFlowState((s) => ({ ...s, gamePlanLines: v })),
      setTimerExpired: (v: boolean) =>
        setPhaseFlowState((s) => ({ ...s, timerExpired: v })),
    }),
    [],
  );

  const screenFlow = useModuleFlow(module.id);

  useEffect(() => {
    if (!screenFlow) return;
    setHideNav(true);
    return () => setHideNav(false);
  }, [screenFlow]);

  if (screenFlow) {
    return (
      <>
        <ScreenFlowRenderer
          key={module.id}
          flow={screenFlow}
          onBack={onBack}
          onCompleteModule={() => {
            setCallStatus(courseId, module.id, "success");
            if (onCompleteModule) onCompleteModule(module.id);
            else onBack();
          }}
        />
        <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
          <DialogContent
            className={cn(
              "course-complete-modal rounded-2xl max-w-md z-[400] border border-border",
            )}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                Module complete
              </DialogTitle>
              <DialogDescription>Skills earned in this mission</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <ul className="space-y-2">
                {skillsEarnedInMission.map((skillId) => (
                  <li
                    key={skillId}
                    className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-medium"
                  >
                    <span className="text-primary">+1</span>
                    {SKILL_CONFIG[skillId].label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground">
                You improved:{" "}
                <span className="font-medium text-foreground">
                  {improvementLine}
                </span>
              </p>
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              {onViewSkillTree && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto gap-2 rounded-xl"
                  onClick={() => {
                    setShowCompleteDialog(false);
                    setCallStatus(courseId, module.id, "success");
                    onViewSkillTree();
                  }}
                >
                  <TreePine className="h-4 w-4" />
                  View skill tree
                </Button>
              )}
              <Button
                className="w-full sm:w-auto rounded-xl"
                onClick={() => {
                  setShowCompleteDialog(false);
                  setCallStatus(courseId, module.id, "success");
                  if (onCompleteModule) onCompleteModule(module.id);
                  else onBack();
                }}
              >
                Next mission
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
      <BlockRenderer
        blocks={orderedBlocks}
        currentBlockIndex={safeIndex}
        completedBlockIds={completedBlockIds}
        onBlockComplete={handleBlockComplete}
        onBack={onBack}
        courseId={courseId}
        moduleId={module.id}
        darkMode={darkMode}
        usePhaseFlow={usePhaseFlow}
        lockedIndices={usePhaseFlow ? lockedIndices : undefined}
        phaseFlowState={usePhaseFlow ? phaseFlowState : undefined}
        phaseFlowActions={usePhaseFlow ? phaseFlowActions : undefined}
      />

      {/* Module Complete Dialog — earned skill + next mission */}
      <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
        <DialogContent
          className={cn(
            "course-complete-modal rounded-2xl max-w-md z-[400] border",
          )}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              Module complete
            </DialogTitle>
            <DialogDescription>Skills earned in this mission</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <ul className="space-y-2">
              {skillsEarnedInMission.map((skillId) => (
                <li
                  key={skillId}
                  className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm font-medium"
                >
                  <span className="text-primary">+1</span>
                  {SKILL_CONFIG[skillId].label}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              You improved:{" "}
              <span className="font-medium text-foreground">
                {improvementLine}
              </span>
            </p>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            {onViewSkillTree && (
              <Button
                variant="outline"
                className="course-complete-skilltree-btn w-full sm:w-auto gap-2 rounded-xl"
                onClick={() => {
                  setShowCompleteDialog(false);
                  setCallStatus(courseId, module.id, "success");
                  onViewSkillTree();
                }}
              >
                <TreePine className="h-4 w-4" />
                View skill tree
              </Button>
            )}
            <Button
              className="w-full sm:w-auto rounded-xl"
              onClick={() => {
                setShowCompleteDialog(false);
                setCallStatus(courseId, module.id, "success");
                if (onCompleteModule) {
                  onCompleteModule(module.id);
                } else {
                  onBack();
                }
              }}
            >
              Next mission
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
