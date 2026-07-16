"use client";

import { useState, useEffect, useCallback } from "react";
import { GraduationCap } from "lucide-react";
import { useHatchLearnTheme } from "@/app/(shell)/(workspace)/hatch/learn/HatchLearnThemeContext";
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
import { useHatchCourseRoomsStore } from "@/store/hatchCourseRoomsStore";
import { setCallStatus } from "../progressStorage";
import {
  getSkillsForModule,
  getImprovementLine,
  SKILL_CONFIG,
} from "../skills";
import type { Module } from "../types";
import { useModuleFlow, ScreenFlowRenderer } from "../screenFlow";
import { ArenaFlow } from "./ArenaFlow";
import { ApplyModulePracticeGate } from "./ApplyModulePracticeGate";

function isArenaModule(module: Module): boolean {
  return module.archetype === "arena" || (Array.isArray(module.block_flow) && module.block_flow[0] === "arena_intro");
}

export interface ModuleRoomProps {
  courseId: string;
  module: Module;
  onBack: () => void;
  onCompleteModule?: (completedModuleId: string) => void | Promise<void>;
  /** Refresh module detail from the server (e.g. after recording practice progress). */
  onRefreshModule?: () => Promise<void>;
  /** Jump to a specific lesson block (from library lesson preview). */
  initialBlockId?: string | null;
  /** Top bar back label (library admin preview). */
  backLabel?: string;
}

export function ModuleRoom({
  courseId,
  module,
  onBack,
  onCompleteModule,
  onRefreshModule,
  initialBlockId = null,
  backLabel,
}: ModuleRoomProps) {
  const { setHideNav } = useHatchLearnTheme();
  const completeBlock = useHatchCourseRoomsStore((s) => s.completeBlock);
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  const [showPracticeGate, setShowPracticeGate] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  const flow = useModuleFlow(module);

  const handleBlockComplete = useCallback(
    (blockId: string) => {
      completeBlock(blockId);
    },
    [completeBlock],
  );

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  const skillsEarnedInMission = getSkillsForModule(module.id, module.title);
  const improvementLine = getImprovementLine(skillsEarnedInMission);

  const needsPractice =
    module.endOfModulePractice?.enabled === true &&
    !module.modulePracticeProgress?.passed;

  const afterLearningContentDone = () => {
    setCallStatus(courseId, module.id, "success");
    if (needsPractice) {
      setShowPracticeGate(true);
    } else {
      setShowCompleteDialog(true);
    }
  };

  const handlePracticePassed = async () => {
    setShowPracticeGate(false);
    if (onRefreshModule) {
      await onRefreshModule();
    }
    setShowCompleteDialog(true);
  };

  const handleNextMission = async () => {
    if (advancing) return;
    setAdvancing(true);
    setShowCompleteDialog(false);
    setCallStatus(courseId, module.id, "success");
    try {
      if (onCompleteModule) {
        await onCompleteModule(module.id);
      } else {
        onBack();
      }
    } finally {
      setAdvancing(false);
    }
  };

  if (isArenaModule(module)) {
    return (
      <>
        <ArenaFlow
          moduleId={module.id}
          moduleTitle={module.title}
          onBack={onBack}
          onCompleteModule={afterLearningContentDone}
        />
        {showPracticeGate && module.endOfModulePractice && (
          <div className="fixed inset-0 z-[360] flex items-center justify-center overflow-y-auto bg-background p-4">
            <ApplyModulePracticeGate
              moduleId={module.id}
              moduleTitle={module.title}
              config={module.endOfModulePractice}
              progress={module.modulePracticeProgress}
              onAfterAttempt={onRefreshModule}
              onPassed={handlePracticePassed}
              onSkip={() => {
                setShowPracticeGate(false);
                onBack();
              }}
            />
          </div>
        )}
        <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
          <DialogContent
            overlayClassName="bg-black/45 backdrop-blur-sm"
            style={{ backgroundColor: "var(--s1)", backgroundImage: "none", opacity: 1, backdropFilter: "none" }}
            className={cn(
              "course-complete-modal rounded-2xl max-w-md z-[400] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-2xl",
            )}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-hatchFlow-accent" />
                Module complete
              </DialogTitle>
              <DialogDescription>Skills earned in this mission</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <ul className="space-y-2">
                {skillsEarnedInMission.map((skillId) => (
                  <li
                    key={skillId}
                    className="flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sm font-medium"
                  >
                    <span className="text-hatchFlow-accent">+1</span>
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
            <DialogFooter
              style={{ backgroundColor: "var(--s2)", backgroundImage: "none", opacity: 1 }}
              className="flex-col gap-2 sm:flex-row !border-[color:var(--line2)] !bg-[color:var(--s2)]"
            >
              <Button
                className="w-full sm:w-auto rounded-xl bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
                disabled={advancing}
                onClick={handleNextMission}
              >
                {advancing ? "Loading..." : "Next mission"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
      <ScreenFlowRenderer
        key={initialBlockId ? `${module.id}-${initialBlockId}` : module.id}
        flow={flow}
        onBack={onBack}
        onCompleteModule={afterLearningContentDone}
        onBlockComplete={handleBlockComplete}
        initialBlockId={initialBlockId}
        backLabel={backLabel}
      />

      {showPracticeGate && module.endOfModulePractice && (
        <div className="fixed inset-0 z-[360] flex items-center justify-center overflow-y-auto bg-background p-4">
          <ApplyModulePracticeGate
            moduleId={module.id}
            moduleTitle={module.title}
            config={module.endOfModulePractice}
            progress={module.modulePracticeProgress}
            onAfterAttempt={onRefreshModule}
            onPassed={handlePracticePassed}
            onSkip={() => {
              setShowPracticeGate(false);
              onBack();
            }}
          />
        </div>
      )}

      <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
        <DialogContent
          overlayClassName="bg-black/45 backdrop-blur-sm"
          style={{ backgroundColor: "var(--s1)", backgroundImage: "none", opacity: 1, backdropFilter: "none" }}
          className={cn(
            "course-complete-modal rounded-2xl max-w-md z-[400] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-2xl",
          )}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-hatchFlow-accent" />
              Module complete
            </DialogTitle>
            <DialogDescription>Skills earned in this mission</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <ul className="space-y-2">
              {skillsEarnedInMission.map((skillId) => (
                <li
                  key={skillId}
                  className="flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sm font-medium"
                >
                  <span className="text-hatchFlow-accent">+1</span>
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
          <DialogFooter
            style={{ backgroundColor: "var(--s2)", backgroundImage: "none", opacity: 1 }}
            className="flex-col gap-2 sm:flex-row !border-[color:var(--line2)] !bg-[color:var(--s2)]"
          >
            <Button
              className="w-full sm:w-auto rounded-xl bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
              disabled={advancing}
              onClick={handleNextMission}
            >
              {advancing ? "Loading..." : "Next mission"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
