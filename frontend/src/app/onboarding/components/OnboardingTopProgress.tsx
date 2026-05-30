'use client';

import { ONBOARDING_FLOW_TOTAL_STEPS } from '@/lib/onboardingFlowMeta';
import { cn } from '@/lib/utils';

type OnboardingTopProgressProps = {
  /** 1-based step in the full flow (e.g. welcome = 1). */
  currentStep: number;
  totalSteps?: number;
  /** Short label after “Step N of M”. */
  label?: string;
  className?: string;
};

export function OnboardingTopProgress({
  currentStep,
  totalSteps = ONBOARDING_FLOW_TOTAL_STEPS,
  label,
  className,
}: OnboardingTopProgressProps) {
  const safeStep = Math.min(Math.max(currentStep, 1), totalSteps);
  const pct = (safeStep / totalSteps) * 100;

  return (
    <div
      className={cn('pointer-events-none select-none', className)}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-valuenow={safeStep}
      aria-label={`Onboarding step ${safeStep} of ${totalSteps}`}
    >
      <div className="h-0.5 w-full bg-[color:var(--onb-blue-soft)]" aria-hidden>
        <div
          className="h-full bg-[color:var(--onb-blue)] shadow-[0_0_12px_rgba(59,130,246,0.35)] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="pt-1.5 text-center text-[11px] font-medium tracking-tight text-[color:var(--t2)] sm:text-xs">
        Step {safeStep} of {totalSteps}
        {label ? (
          <>
            {' '}
            · {label}
          </>
        ) : null}
      </p>
    </div>
  );
}
