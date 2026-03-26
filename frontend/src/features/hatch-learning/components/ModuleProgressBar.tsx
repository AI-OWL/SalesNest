'use client';

import { cn } from '@/lib/utils';

interface ModuleProgressBarProps {
  completedModules: number;
  totalModules: number;
  progressPercent: number;
}

export function ModuleProgressBar({
  completedModules,
  totalModules,
  progressPercent,
}: ModuleProgressBarProps) {
  const steps = Array.from({ length: totalModules }, (_, i) => i);

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <div className="flex items-center gap-2 w-full justify-center">
        {steps.map((stepIndex) => {
          const isCompleted = stepIndex < completedModules;
          const isCurrent = stepIndex === completedModules;

          return (
            <div key={stepIndex} className="flex items-center gap-2">
              <div
                className={cn(
                  'w-3.5 h-3.5 rounded-full border-2 transition-colors duration-300',
                  isCompleted
                    ? 'bg-primary border-primary'
                    : isCurrent
                      ? 'bg-transparent border-primary'
                      : 'bg-transparent border-muted-foreground/30',
                )}
              />
              {stepIndex < totalModules - 1 && (
                <div
                  className={cn(
                    'h-0.5 w-6 transition-colors duration-300',
                    isCompleted ? 'bg-primary' : 'bg-muted-foreground/20',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
      <span className="text-sm text-muted-foreground">
        {progressPercent}% complete
      </span>
    </div>
  );
}
