'use client';

import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

interface PlacementProgressProps {
  currentStep: 'landing' | 'quiz' | 'calls' | 'results';
  className?: string;
}

const steps = [
  { key: 'landing', label: 'Start' },
  { key: 'quiz', label: 'Quiz' },
  { key: 'calls', label: 'Calls' },
  { key: 'results', label: 'Results' },
] as const;

const stepOrder = { landing: 0, quiz: 1, calls: 2, results: 3 };

export function PlacementProgress({ currentStep, className }: PlacementProgressProps) {
  const currentIndex = stepOrder[currentStep];

  return (
    <div className={cn('flex items-center gap-2', className)}>
      {steps.map((step, i) => {
        const isComplete = i < currentIndex;
        const isCurrent = i === currentIndex;

        return (
          <div key={step.key} className="flex items-center gap-2">
            {i > 0 && (
              <div
                className={cn(
                  'w-8 h-0.5 rounded-full transition-colors duration-300',
                  isComplete ? 'bg-primary' : 'bg-border'
                )}
              />
            )}
            <div className="flex items-center gap-1.5">
              <div
                className={cn(
                  'w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-all duration-300',
                  isComplete && 'bg-primary text-primary-foreground',
                  isCurrent &&
                    'bg-primary/10 text-primary border-2 border-primary',
                  !isComplete && !isCurrent && 'bg-muted text-muted-foreground'
                )}
              >
                {isComplete ? <Check className="w-3.5 h-3.5" /> : i + 1}
              </div>
              <span
                className={cn(
                  'text-sm font-medium',
                  isCurrent ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {step.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
