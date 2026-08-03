'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import { cn } from '@/lib/utils';

interface OnboardingProgressBarProps {
  /** When set (0 to 100), drives the bar directly (unified scroll flows). */
  percent?: number | null;
  currentStep?: number;
  totalSteps?: number;
  pathLabel?: string;
}

export function OnboardingProgressBar({
  percent: percentProp,
  currentStep = 1,
  totalSteps = 1,
}: OnboardingProgressBarProps) {
  const pathname = usePathname() ?? '';
  /** Path picker (`/onboarding`) has no fixed coach rail , don’t reserve horizontal space. */
  const reserveCoachRail = pathname !== '/onboarding';

  const target =
    typeof percentProp === 'number' && !Number.isNaN(percentProp)
      ? Math.min(100, Math.max(0, Math.round(percentProp)))
      : Math.round((currentStep / Math.max(1, totalSteps)) * 100);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    // Small delay so the browser paints at 0 first, then animates to target
    const id = requestAnimationFrame(() => setPercent(target));
    return () => cancelAnimationFrame(id);
  }, [target]);

  return (
    <div
      className={cn(
        'w-full pt-4 md:pt-5',
        onboardingShellRowClass({ reserveRail: reserveCoachRail })
      )}
    >
      <div
        className="h-3.5 rounded-full border border-border/80 bg-muted/90 p-[3px] shadow-[inset_0_1px_3px_hsl(var(--foreground)/0.08)] dark:shadow-[inset_0_1px_4px_hsl(0_0%_0%/0.35)] dark:bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="relative h-full overflow-hidden rounded-full"
          style={{
            width: `${percent}%`,
            transition: 'width 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
            background: 'linear-gradient(180deg, hsl(var(--primary)) 0%, hsl(var(--primary-hover)) 100%)',
          }}
        >
          <div
            className="absolute inset-x-0 top-1/2 mx-1 h-[40%] -translate-y-1/2 rounded-full bg-primary-foreground/25 dark:bg-primary-foreground/15"
            style={{ filter: 'blur(0.5px)' }}
            aria-hidden
          />
        </div>
      </div>
    </div>
  );
}
