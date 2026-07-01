'use client';

import { ChevronLeft } from 'lucide-react';
import { ONBOARDING_FLOW_TOTAL_STEPS } from '@/lib/onboardingFlowMeta';
import { cn } from '@/lib/utils';

type OnboardingTopProgressProps = {
  /** 1-based step in the full flow (e.g. welcome = 1). */
  currentStep: number;
  totalSteps?: number;
  /** Short label after “Step N of M”. */
  label?: string;
  className?: string;
  /** Progress bar spans the full viewport width; label stays in the padded layout. */
  fullWidthBar?: boolean;
  /** When set, shows a back control beside the step label. */
  onBack?: () => void;
};

const backBtnCls =
  'pointer-events-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

export function OnboardingTopProgress({
  currentStep,
  totalSteps = ONBOARDING_FLOW_TOTAL_STEPS,
  label,
  className,
  fullWidthBar = false,
  onBack,
}: OnboardingTopProgressProps) {
  const safeStep = Math.min(Math.max(currentStep, 1), totalSteps);
  const pct = (safeStep / totalSteps) * 100;

  const barFill = (
    <div
      className="h-full bg-[color:var(--onb-blue)] shadow-[0_0_12px_rgba(59,130,246,0.35)] transition-[width] duration-500 ease-out"
      style={{ width: `${pct}%` }}
    />
  );

  const stepLabel = (
    <>
      Step {safeStep} of {totalSteps}
      {label ? (
        <>
          {' '}
          · {label}
        </>
      ) : null}
    </>
  );

  return (
    <div
      className={cn('pointer-events-none select-none', className)}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-valuenow={safeStep}
      aria-label={`Onboarding step ${safeStep} of ${totalSteps}`}
    >
      {fullWidthBar ? (
        <div className="fixed inset-x-0 top-0 z-[3] h-0.5 bg-[color:var(--onb-blue-soft)]" aria-hidden>
          {barFill}
        </div>
      ) : (
        <div className="h-0.5 w-full bg-[color:var(--onb-blue-soft)]" aria-hidden>
          {barFill}
        </div>
      )}
      {onBack ? (
        <div className="flex items-center gap-2 pt-1.5">
          <button type="button" onClick={onBack} className={backBtnCls} aria-label="Back">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <p className="min-w-0 flex-1 text-center text-[11px] font-medium tracking-tight text-[color:var(--t2)] sm:text-xs">
            {stepLabel}
          </p>
          <span className="h-8 w-8 shrink-0" aria-hidden />
        </div>
      ) : (
        <p className="pt-1.5 text-center text-[11px] font-medium tracking-tight text-[color:var(--t2)] sm:text-xs">
          {stepLabel}
        </p>
      )}
    </div>
  );
}
