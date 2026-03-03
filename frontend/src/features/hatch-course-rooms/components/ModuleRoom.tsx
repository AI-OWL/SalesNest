"use client";

import { useState, useMemo, useEffect } from "react";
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
  setCallStatus,
} from "../progressStorage";
import { useHatchCourseRoomsStore } from "@/store/hatchCourseRoomsStore";
import {
  getSkillsForModule,
  getImprovementLine,
  SKILL_CONFIG,
} from "../skills";
import { getBlockId, type Module } from "../types";

export interface ModuleRoomProps {
  courseId: string;
  module: Module;
  onBack: () => void;
  onCompleteModule?: (completedModuleId: string) => void;
  onViewSkillTree?: () => void;
}

export function ModuleRoom({
  courseId,
  module,
  onBack,
  onCompleteModule,
  onViewSkillTree,
}: ModuleRoomProps) {
  const { darkMode } = useHatchLearnTheme();
  const completeBlockFromStore = useHatchCourseRoomsStore((s) => s.completeBlock);
  const [completedBlockIds, setCompletedBlockIds] = useState<Set<string>>(
    new Set(),
  );
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);

  useEffect(() => {
    setCompletedBlockIds(getCompletedBlocks(courseId, module.id));
  }, [courseId, module.id]);

  const progress = getModuleProgress(courseId, module.id, module.blocks.length);

  const currentBlockIndex = useMemo(() => {
    const idx = module.blocks.findIndex(
      (b) => !completedBlockIds.has(getBlockId(b)),
    );
    return idx >= 0 ? idx : module.blocks.length - 1;
  }, [module.blocks, completedBlockIds]);

  const skillsEarnedInMission = useMemo(
    () => getSkillsForModule(module.id, module.title),
    [module.id, module.title],
  );
  const improvementLine = getImprovementLine(skillsEarnedInMission);

  const handleBlockComplete = (blockId: string) => {
    completeBlockFromStore(blockId);
    setCompletedBlockIds((prev) => {
      const next = new Set(prev).add(blockId);
      const total = module.blocks.length;
      if (total > 0 && next.size >= total) {
        setShowCompleteDialog(true);
      }
      return next;
    });
  };

  return (
    <>
      {/* BlockRenderer handles all layout — floor overview + full-screen block focus */}
      <BlockRenderer
        blocks={module.blocks}
        currentBlockIndex={currentBlockIndex}
        completedBlockIds={completedBlockIds}
        onBlockComplete={handleBlockComplete}
        onBack={onBack}
        courseId={courseId}
        moduleId={module.id}
        darkMode={darkMode}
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
