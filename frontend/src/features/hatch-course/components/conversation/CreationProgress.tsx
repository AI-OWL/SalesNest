'use client';

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { Zap, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CreationStep } from '@/store/hatchCourseStore';

interface CreationProgressProps {
  steps: CreationStep[];
  currentStepIndex: number;
  className?: string;
  /** Override default "Creating your course…" heading. */
  heading?: string;
  /** Override the footer timing hint under the progress bar. */
  timingHint?: string;
}

/** Slight credit for the in-flight step so the bar moves during long single-step work (e.g. planning). */
function progressValue(steps: CreationStep[]): number {
  if (steps.length === 0) return 0;
  const completed = steps.filter((s) => s.status === 'completed').length;
  const hasActive = steps.some((s) => s.status === 'in_progress');
  const credit = hasActive ? 0.22 : 0;
  return Math.min(100, Math.round(((completed + credit) / steps.length) * 100));
}

const rowVariants = {
  initial: { opacity: 0, x: -8 },
  animate: { opacity: 1, x: 0 },
};

export function CreationProgress({
  steps,
  currentStepIndex,
  className,
  heading = 'Creating your course…',
  timingHint,
}: CreationProgressProps) {
  const activeRef = useRef<HTMLDivElement>(null);
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const activeIndex = steps.findIndex((s) => s.status === 'in_progress');
  const fallbackActive = currentStepIndex >= 0 ? currentStepIndex : -1;
  const highlightedIndex = activeIndex >= 0 ? activeIndex : fallbackActive;
  const progressPercent = progressValue(steps);
  const activeLabel = highlightedIndex >= 0 ? steps[highlightedIndex]?.label : null;
  const isPlanningOnly = steps.length === 1 && steps[0]?.status === 'in_progress';
  const resolvedTimingHint =
    timingHint ??
    (isPlanningOnly
      ? 'Planning your module sequence — this part usually takes under a minute.'
      : 'Each module can take several minutes while we generate lessons and practice screens. You can keep this tab open.');

  useEffect(() => {
    if (activeIndex < 0 || !activeRef.current) return;
    activeRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeIndex]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
      className={cn(
        'app-surface-card space-y-4 rounded-2xl p-4 sm:p-5',
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy={steps.some((s) => s.status === 'in_progress')}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex items-center gap-2.5">
          <motion.span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/15"
            animate={isPlanningOnly ? { scale: [1, 1.04, 1] } : {}}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Zap className="h-4 w-4 text-warning" aria-hidden />
          </motion.span>
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{heading}</h3>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              {activeLabel ? (
                <>
                  Now working on:{' '}
                  <span className="font-medium text-foreground">{activeLabel}</span>
                </>
              ) : (
                'Finishing up…'
              )}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {activeIndex >= 0
              ? `Step ${activeIndex + 1} of ${steps.length}`
              : `${Math.min(completedCount, steps.length)} of ${steps.length} done`}
          </p>
          <p className="text-lg font-bold tabular-nums text-foreground">{progressPercent}%</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={false}
            animate={{ width: `${progressPercent}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 22, mass: 0.8 }}
          />
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{resolvedTimingHint}</p>
      </div>

      <LayoutGroup>
        <ul className="max-h-[min(52vh,420px)] space-y-2 overflow-y-auto pr-1">
          <AnimatePresence initial={false} mode="popLayout">
            {steps.map((step, index) => {
              const isActive = step.status === 'in_progress';
              const isDone = step.status === 'completed';
              const isPending = step.status === 'pending';

              return (
                <motion.li
                  key={`${index}-${step.label}`}
                  layout
                  variants={rowVariants}
                  initial="initial"
                  animate="animate"
                  transition={{ layout: { type: 'spring', stiffness: 380, damping: 34 }, delay: index * 0.02 }}
                  className="list-none"
                >
                  <motion.div
                    ref={isActive ? activeRef : undefined}
                    layout
                    className={cn(
                      'relative flex items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                      isDone &&
                        'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:var(--bt)] dark:border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line))] dark:bg-[color:var(--bt)]/80',
                      isActive && 'border-[color:var(--bb)] bg-[color:var(--bt)] ring-2 ring-[color:var(--blue)]/25',
                      isPending && 'border-[color:var(--line2)]/80 bg-[color:var(--s3)]/70 dark:border-[color:var(--line)]/80',
                    )}
                  >
                    <span className="mt-0.5 shrink-0" aria-hidden>
                      {isDone && <CheckCircle2 className="h-4 w-4 text-[color:var(--blue)]" />}
                      {isActive && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[color:var(--blue)]" aria-hidden />
                      )}
                      {isPending && (
                        <Circle className="h-4 w-4 text-[color:var(--t3)]/80" strokeWidth={1.5} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-[13px] font-medium leading-snug',
                          isDone && 'text-[color:var(--blue)]',
                          isActive && 'text-[color:var(--t1)]',
                          isPending && 'text-[color:var(--t2)]',
                        )}
                      >
                        {step.label}
                      </p>
                      {isActive && (
                        <p className="mt-1 text-[11px] leading-snug text-[color:var(--t2)]">
                          Generating content for this module…
                        </p>
                      )}
                    </div>
                  </motion.div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </LayoutGroup>
    </motion.div>
  );
}
