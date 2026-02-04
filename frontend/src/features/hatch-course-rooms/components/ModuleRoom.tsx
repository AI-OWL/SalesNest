'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Circle, RotateCcw, ChevronDown, ChevronUp, GraduationCap, TreePine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { BlockRenderer } from './blocks';
import { getCompletedBlocks, getModuleProgress, setBlockCompleted } from '../progressStorage';
import {
  getSkillsForModule,
  getImprovementLine,
  SKILL_CONFIG,
  type SkillId,
} from '../skills';
import { getBlockId, type Block, type Module } from '../types';

const STEP_LABELS: Record<string, string> = {
  read: 'Prep',
  quiz: 'Checkpoint',
  interactive_call: 'Call',
  reflection: 'Reflect',
};

function getStepperSteps(blocks: Block[]): { label: string; type: string }[] {
  const seen = new Set<string>();
  const steps: { label: string; type: string }[] = [];
  blocks.forEach((b) => {
    if (!seen.has(b.type)) {
      seen.add(b.type);
      steps.push({ label: STEP_LABELS[b.type] ?? b.type, type: b.type });
    }
  });
  return steps;
}

function getStepProgress(blocks: Block[], completedIds: Set<string>): number {
  const steps = getStepperSteps(blocks);
  if (steps.length === 0) return 0;
  let completedSteps = 0;
  for (const step of steps) {
    const hasCompleted = blocks.some((b) => b.type === step.type && completedIds.has(getBlockId(b)));
    if (hasCompleted) completedSteps += 1;
  }
  return Math.round((completedSteps / steps.length) * 100);
}

export interface ModuleRoomProps {
  courseId: string;
  module: Module;
  onBack: () => void;
  /** Called when user clicks "Next mission" after completing the module. */
  onCompleteModule?: () => void;
  /** Called when user clicks "View skill tree" (e.g. go back to overview and scroll to tree). */
  onViewSkillTree?: () => void;
}

export function ModuleRoom({
  courseId,
  module,
  onBack,
  onCompleteModule,
  onViewSkillTree,
}: ModuleRoomProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [completedBlockIds, setCompletedBlockIds] = useState<Set<string>>(new Set());
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);

  useEffect(() => {
    setCompletedBlockIds(getCompletedBlocks(courseId, module.id));
  }, [courseId, module.id]);

  const progress = getModuleProgress(courseId, module.id, module.blocks.length);
  const allComplete = module.blocks.length > 0 && progress >= 100;
  const steps = useMemo(() => getStepperSteps(module.blocks), [module.blocks]);
  const stepProgress = useMemo(
    () => getStepProgress(module.blocks, completedBlockIds),
    [module.blocks, completedBlockIds]
  );

  const skillsEarnedInMission = useMemo(
    () => getSkillsForModule(module.id, module.title),
    [module.id, module.title]
  );
  const improvementLine = getImprovementLine(skillsEarnedInMission);

  const handleBlockComplete = (blockId: string) => {
    setBlockCompleted(courseId, module.id, blockId, true);
    const next = new Set(completedBlockIds).add(blockId);
    setCompletedBlockIds(next);
    const total = module.blocks.length;
    if (total > 0 && next.size >= total) {
      setShowCompleteDialog(true);
    }
  };

  const handleCompleteModuleClick = () => {
    setShowCompleteDialog(true);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8">
      {/* Main content */}
      <div className="flex-1 min-w-0">
        {/* Room header */}
        <header className="mb-8">
          <Button
            variant="ghost"
            size="sm"
            className="mb-4 gap-2 text-muted-foreground hover:text-foreground"
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {module.title}
          </h1>
          {module.description && (
            <p className="mt-2 text-muted-foreground">{module.description}</p>
          )}

          {/* Stepper: Prep → Checkpoint → Call → Reflect */}
          {steps.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {steps.map((step, i) => (
                <span
                  key={step.type}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground"
                >
                  {step.label}
                  {i < steps.length - 1 && (
                    <span className="text-muted-foreground/50">→</span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Module progress bar */}
          <div className="mt-4">
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>Module progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="h-2 rounded-full" />
          </div>

          {allComplete && (
            <Button
              className="mt-4 gap-2 rounded-xl"
              onClick={handleCompleteModuleClick}
            >
              <GraduationCap className="h-4 w-4" />
              Complete module
            </Button>
          )}
        </header>

        {/* Module Complete dialog */}
        <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
          <DialogContent className="rounded-2xl max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                Module complete
              </DialogTitle>
              <DialogDescription>
                Skills earned in this mission
              </DialogDescription>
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
                You improved: <span className="font-medium text-foreground">{improvementLine}</span>
              </p>
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              {onViewSkillTree && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto gap-2 rounded-xl"
                  onClick={() => {
                    setShowCompleteDialog(false);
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
                  if (onCompleteModule) {
                    onCompleteModule();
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

        <BlockRenderer
          blocks={module.blocks}
          completedBlockIds={completedBlockIds}
          onBlockComplete={handleBlockComplete}
          courseId={courseId}
          moduleId={module.id}
        />
      </div>

      {/* Right sidebar: desktop always visible; mobile accordion */}
      <aside className="lg:w-72 shrink-0">
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-left text-sm font-medium"
          >
            Mission checklist
            {sidebarOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {sidebarOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <SidebarContent
                module={module}
                completedBlockIds={completedBlockIds}
              />
            </motion.div>
          )}
        </div>
        <div className="hidden lg:block sticky top-24">
          <SidebarContent
            module={module}
            completedBlockIds={completedBlockIds}
          />
        </div>
      </aside>
    </div>
  );
}

function SidebarContent({
  module,
  completedBlockIds,
}: {
  module: Module;
  completedBlockIds: Set<string>;
}) {
  const skillsEarned = getSkillsForModule(module.id, module.title);

  return (
    <Card className="rounded-2xl border border-border shadow-soft">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">Mission checklist</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <ul className="space-y-2">
          {module.blocks.map((block) => {
            const id = getBlockId(block);
            const done = completedBlockIds.has(id);
            return (
              <li
                key={id}
                className="flex items-center gap-2 text-sm"
              >
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <span className={done ? 'text-muted-foreground line-through' : 'text-foreground'}>
                  {block.title}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="h-px bg-border" />

        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Skills earned</p>
          <div className="flex flex-wrap gap-1.5">
            {skillsEarned.map((skillId) => (
              <span
                key={skillId}
                className="inline-flex items-center rounded-lg border border-primary/20 bg-primary/5 px-2 py-1 text-xs font-medium text-foreground"
              >
                {SKILL_CONFIG[skillId].label}
              </span>
            ))}
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="w-full rounded-xl gap-2"
          disabled
        >
          <RotateCcw className="h-4 w-4" />
          Replay last block
        </Button>
      </CardContent>
    </Card>
  );
}

