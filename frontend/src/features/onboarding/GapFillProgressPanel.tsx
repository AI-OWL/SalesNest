'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GapFillPhase } from '@/features/onboarding/submitOnboardingGapFill';

type Step = {
  id: GapFillPhase;
  label: string;
};

const ALL_STEPS: Step[] = [
  { id: 'validating', label: 'Checking your answer' },
  { id: 'analyzing', label: 'Reading your document' },
  { id: 'saving', label: 'Updating Company Information' },
  { id: 'scoring', label: 'Scoring for course readiness' },
];

function stepIndex(phase: GapFillPhase, hasFiles: boolean): number {
  const order: GapFillPhase[] = hasFiles
    ? ['validating', 'analyzing', 'saving', 'scoring']
    : ['validating', 'saving', 'scoring'];
  const idx = order.indexOf(phase);
  return idx >= 0 ? idx : 0;
}

/** Clean ring spinner sized for step markers. */
function StepSpinner() {
  return (
    <span
      className="block h-[18px] w-[18px] animate-spin rounded-full border-2 border-[color:var(--onb-blue)]/20 border-t-[color:var(--onb-blue)]"
      aria-hidden
    />
  );
}

type Props = {
  phase: GapFillPhase;
  fieldLabel: string;
  hasFiles?: boolean;
  className?: string;
};

/** Flat, timeline-style progress while a gap field is saved and scored. */
export function GapFillProgressPanel({ phase, fieldLabel, hasFiles = false, className }: Props) {
  const steps = hasFiles ? ALL_STEPS : ALL_STEPS.filter((s) => s.id !== 'analyzing');
  const activeIdx = stepIndex(phase, hasFiles);
  const isDone = phase === 'done';
  const progressPct = isDone ? 100 : Math.round(((activeIdx + 0.5) / steps.length) * 100);

  return (
    <div
      className={cn('py-1', className)}
      role="status"
      aria-live="polite"
      aria-label={`Saving ${fieldLabel}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">
          Saving “{fieldLabel}”
        </p>
        <p className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">
          {hasFiles ? 'Usually under 2 min' : '15–45 sec'}
        </p>
      </div>

      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
        <div
          className="h-full rounded-full bg-[color:var(--onb-blue)] transition-[width] duration-700 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <ol className="mt-4">
        {steps.map((step, idx) => {
          const done = idx < activeIdx || isDone;
          const active = idx === activeIdx && !isDone;
          const last = idx === steps.length - 1;

          return (
            <li key={step.id} className="relative flex gap-3 pb-4 last:pb-0">
              {!last ? (
                <span
                  className={cn(
                    'absolute left-[8.5px] top-[20px] bottom-0 w-px',
                    done ? 'bg-[color:var(--onb-blue)]/40' : 'bg-[color:var(--s3)]',
                  )}
                  aria-hidden
                />
              ) : null}

              <span className="relative z-[1] flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                {done ? (
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[color:var(--onb-blue)]">
                    <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} aria-hidden />
                  </span>
                ) : active ? (
                  <StepSpinner />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--s4)]" aria-hidden />
                )}
              </span>

              <span
                className={cn(
                  'pt-px text-sn-sm leading-[18px]',
                  active
                    ? 'font-medium text-[color:var(--t1)]'
                    : done
                      ? 'text-[color:var(--t2)]'
                      : 'text-[color:var(--t3)]',
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t3)]">
        Sit tight — we validate your content and update the score automatically.
      </p>
    </div>
  );
}
