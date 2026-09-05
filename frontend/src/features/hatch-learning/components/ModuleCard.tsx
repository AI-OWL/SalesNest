'use client';

import { motion } from 'framer-motion';
import { BookOpen, CheckCircle2, Lock, PlayCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleSummary } from '@/features/hatch-learning/api';

interface ModuleCardProps {
  module: ModuleSummary;
  isCurrent: boolean;
  isLocked: boolean;
  onClick: () => void;
}

function getStatusConfig(progressStatus: string, isLocked: boolean) {
  if (isLocked) {
    return {
      label: 'Locked',
      icon: Lock,
      badgeClass: 'bg-muted text-muted-foreground',
    };
  }

  switch (progressStatus) {
    case 'completed':
      return {
        label: 'Completed',
        icon: CheckCircle2,
        badgeClass: 'bg-success/15 text-success',
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        icon: PlayCircle,
        badgeClass: 'bg-primary/15 text-primary',
      };
    default:
      return {
        label: 'Not Started',
        icon: BookOpen,
        badgeClass: 'bg-muted text-muted-foreground',
      };
  }
}

export function ModuleCard({
  module,
  isCurrent,
  isLocked,
  onClick,
}: ModuleCardProps) {
  const status = getStatusConfig(module.progress_status, isLocked);
  const StatusIcon = status.icon;

  return (
    <motion.button
      onClick={isLocked ? undefined : onClick}
      disabled={isLocked}
      whileHover={isLocked ? undefined : { scale: 1.02 }}
      whileTap={isLocked ? undefined : { scale: 0.98 }}
      className={cn(
        'w-full flex items-start gap-4 p-5 rounded-xl border text-left transition-colors',
        isLocked
          ? 'opacity-50 cursor-not-allowed border-border bg-card'
          : isCurrent
            ? 'border-primary/50 bg-primary/5 shadow-glow'
            : 'border-border bg-card hover:border-primary/30',
      )}
    >
      <div
        className={cn(
          'flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center',
          isLocked
            ? 'bg-muted text-muted-foreground'
            : isCurrent
              ? 'bg-primary text-primary-foreground'
              : module.progress_status === 'completed'
                ? 'bg-success text-success-foreground'
                : 'bg-muted text-muted-foreground',
        )}
      >
        <StatusIcon className="w-5 h-5" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-foreground truncate">
            {module.title}
          </h3>
          <span
            className={cn(
              'flex-shrink-0 text-xs font-medium px-2.5 py-1 rounded-full',
              status.badgeClass,
            )}
          >
            {status.label}
          </span>
        </div>

        {module.description && (
          <p className="mt-1 line-clamp-2 text-sm text-[color:var(--t2)]">
            {module.description}
          </p>
        )}

        <div className="mt-3 flex items-center gap-3">
          <span className="text-xs text-[color:var(--t2)]">
            {module.blocks_completed}/{module.blocks_total} blocks
          </span>
          {module.is_required && (
            <span className="text-xs font-medium text-warning">Required</span>
          )}
          {module.has_milestone_call && (
            <span className="text-xs text-[color:var(--t2)]">Milestone call</span>
          )}
          {module.has_assessment_quiz && (
            <span className="text-xs text-[color:var(--t2)]">Quiz</span>
          )}
        </div>
      </div>
    </motion.button>
  );
}
