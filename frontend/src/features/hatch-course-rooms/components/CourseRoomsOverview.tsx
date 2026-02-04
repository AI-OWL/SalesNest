'use client';

import { motion } from 'framer-motion';
import {
  DoorOpen,
  Clock,
  MessageCircle,
  Headphones,
  Shield,
  Target,
  ListChecks,
  BookOpen,
  Zap,
  Phone,
  PenLine,
  ArrowRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { getModuleProgress } from '../progressStorage';
import { getSkillProgress, getSkillsForModule, SKILL_CONFIG, type SkillId } from '../skills';
import { SkillTreeGraph } from './SkillTreeGraph';
import type { Course, Module, ModuleDifficulty } from '../types';
import type { Block } from '../types';

const SKILL_ICONS: Record<SkillId, React.ComponentType<{ className?: string }>> = {
  discovery: MessageCircle,
  listening: Headphones,
  objections: Shield,
  value_framing: Target,
  closing: Target,
  next_steps: ListChecks,
};

const BLOCK_STEP: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; order: number }> = {
  read: { label: 'Prep', icon: BookOpen, order: 0 },
  quiz: { label: 'Checkpoint', icon: Zap, order: 1 },
  interactive_call: { label: 'Call', icon: Phone, order: 2 },
  reflection: { label: 'Reflect', icon: PenLine, order: 3 },
};

const difficultyVariant: Record<ModuleDifficulty, 'secondary' | 'warning' | 'destructive'> = {
  easy: 'secondary',
  medium: 'warning',
  hard: 'destructive',
};

function getModuleStepperSteps(blocks: Block[]): { label: string; type: string }[] {
  const seen = new Set<string>();
  const steps: { label: string; type: string }[] = [];
  blocks.forEach((b) => {
    if (!seen.has(b.type)) {
      seen.add(b.type);
      const config = BLOCK_STEP[b.type];
      if (config) steps.push({ label: config.label, type: b.type });
    }
  });
  steps.sort((a, b) => (BLOCK_STEP[a.type]?.order ?? 99) - (BLOCK_STEP[b.type]?.order ?? 99));
  return steps;
}

interface ModuleRoomCardProps {
  module: Module;
  courseId: string;
  onEnter: (moduleId: string) => void;
}

function ModuleRoomCard({ module, courseId, onEnter }: ModuleRoomCardProps) {
  const progress = getModuleProgress(courseId, module.id, module.blocks.length);
  const skills = getSkillsForModule(module.id, module.title);
  const stepperSteps = getModuleStepperSteps(module.blocks);

  return (
    <motion.div
      className="h-full"
      style={{ zIndex: 20 }}
      whileHover={{
        y: -6,
        transition: { duration: 0.2 },
      }}
      whileTap={{ scale: 0.98 }}
    >
      <Card
        variant="default"
        className={cn(
          'h-full rounded-2xl overflow-hidden border border-white/60',
          'bg-white/40 backdrop-blur-md',
          'shadow-purple-soft transition-all duration-300',
          'hover:shadow-[0_25px_50px_-12px_rgba(124,58,237,0.4)]'
        )}
      >
        {/* Top accent line */}
        <div className="h-1 w-full bg-gradient-to-r from-[#A78BFA] via-[#7C3AED] to-[#A78BFA] opacity-90" />

        <CardHeader className="pb-2 pt-5">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2 opacity-60" style={{ color: '#2E1065' }}>
            Training Zone
          </p>
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#A78BFA]/20 text-[#7C3AED]">
              <DoorOpen className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-semibold leading-tight" style={{ color: '#2E1065' }}>
                {module.title}
              </h3>
              <p className="text-sm line-clamp-2 mt-1 opacity-80" style={{ color: '#2E1065' }}>
                {module.description}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant={difficultyVariant[module.difficulty]} size="sm" className="rounded-lg">
                  {module.difficulty.charAt(0).toUpperCase() + module.difficulty.slice(1)}
                </Badge>
                <span className="flex items-center gap-1 text-xs opacity-70" style={{ color: '#2E1065' }}>
                  <Clock className="h-3.5 w-3.5" />
                  ~{module.estMinutes} min
                </span>
              </div>
            </div>
          </div>

          {/* Improves: skill chips */}
          <div className="mt-3">
            <p className="text-xs font-medium mb-1.5 opacity-60" style={{ color: '#2E1065' }}>Improves:</p>
            <div className="flex flex-wrap gap-1.5">
              {skills.map((skillId) => (
                <span
                  key={skillId}
                  className="inline-flex items-center rounded-lg border border-[#7C3AED]/20 bg-[#A78BFA]/10 px-2 py-0.5 text-xs font-medium"
                  style={{ color: '#2E1065' }}
                >
                  {SKILL_CONFIG[skillId].label}
                </span>
              ))}
            </div>
          </div>

          {/* 3-stage progress: Prep, Checkpoint, Reflect (with Call if present) */}
          {stepperSteps.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {stepperSteps.map((step, i) => {
                const config = BLOCK_STEP[step.type];
                const Icon = config?.icon;
                const completed = progress >= Math.round(((i + 1) / stepperSteps.length) * 100);
                return (
                  <span
                    key={step.type}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium',
                      completed ? 'bg-[#A78BFA]/25 text-[#7C3AED]' : 'bg-[#7C3AED]/10 opacity-70'
                    )}
                    style={{ color: completed ? undefined : '#2E1065' }}
                  >
                    {Icon && <Icon className="h-3 w-3" />}
                    {step.label}
                    {i < stepperSteps.length - 1 && (
                      <span className="opacity-40" style={{ color: '#2E1065' }}>/</span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </CardHeader>

        <CardContent className="pt-0 space-y-4">
          <div>
            <div className="flex justify-between text-xs mb-1 opacity-70" style={{ color: '#2E1065' }}>
              <span>Room progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="h-2 rounded-full bg-[#7C3AED]/15" />
          </div>
          <Button
            className="w-full rounded-xl gap-2 font-semibold text-white border-0 bg-gradient-to-r from-[#A78BFA] to-[#7C3AED] hover:opacity-95 hover:-translate-y-0.5 transition-all duration-200 shadow-purple-soft"
            onClick={() => onEnter(module.id)}
          >
            Start Mission
            <ArrowRight className="h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export interface CourseRoomsOverviewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  /** Optional: scroll target id (kept for compatibility; no sidebar in Training World). */
  skillTreeRefId?: string;
}

const CORE_SKILL_COUNT = 6;

function getCourseProgressPercent(course: Course, courseId: string): number {
  if (course.modules.length === 0) return 0;
  const total = course.modules.reduce((acc, m) => {
    return acc + getModuleProgress(courseId, m.id, m.blocks.length);
  }, 0);
  return Math.round(total / course.modules.length);
}

export function CourseRoomsOverview({ course, onEnterModule, skillTreeRefId = 'skill-tree' }: CourseRoomsOverviewProps) {
  const skillProgress = getSkillProgress(course, course.id);
  const masteredCount = skillProgress.filter((s) => s.level > 0 || s.progress > 0).length;
  const courseProgressPercent = getCourseProgressPercent(course, course.id);

  return (
    <div
      id={skillTreeRefId}
      className="relative min-h-screen overflow-hidden scroll-mt-24"
    >
      {/* Skill tree graph (center-right, behind content) */}
      <SkillTreeGraph skills={skillProgress} />

      {/* Page content: main + sidebar */}
      <div className="relative z-20 flex gap-8 py-8 lg:py-12 pl-4 sm:pl-6 lg:pl-8 pr-4 sm:pr-6 md:pr-4">
        <div className="min-w-0 flex-1 max-w-2xl">
          {/* Header: title + progress */}
          <header className="relative z-30 mb-10" style={{ color: '#2E1065' }}>
            <h1 className="text-3xl font-bold tracking-tight">
              {course.title}
            </h1>
            {course.description && (
              <p className="mt-2 opacity-80">{course.description}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <p className="text-sm font-medium text-[#7C3AED]">
                You&apos;re progressing toward: Discovery Pro
              </p>
              <p className="text-sm opacity-80">
                You&apos;ve mastered {masteredCount} of {CORE_SKILL_COUNT} core skills
              </p>
            </div>
            {/* Course progress % */}
            <div className="mt-3 flex items-center gap-3">
              <span className="text-sm opacity-80">Course Progress: {courseProgressPercent}%</span>
              <div className="h-2 w-32 overflow-hidden rounded-full bg-[#7C3AED]/15">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#A78BFA] to-[#7C3AED]"
                  initial={{ width: 0 }}
                  animate={{ width: `${courseProgressPercent}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </div>
            </div>
          </header>

          {/* Training Zone cards */}
          <div className="grid grid-cols-1 gap-6">
            {course.modules.map((module) => (
              <ModuleRoomCard
                key={module.id}
                module={module}
                courseId={course.id}
                onEnter={onEnterModule}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
