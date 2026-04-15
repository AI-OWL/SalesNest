'use client';

import { usePathname, useRouter } from 'next/navigation';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import { cn } from '@/lib/utils';

/**
 * Fixed top bar for nested onboarding routes (not `/onboarding` path picker — that uses `OnboardingPathPickerHeader`).
 * Uses the same horizontal shell as progress + main content so edges align with the Live Coach rail.
 */
export function OnboardingBackHeader() {
  const router = useRouter();
  const pathname = usePathname() ?? '';

  return (
    <header
      className={cn(
        'onboarding-back-header fixed inset-x-0 top-0 z-[100] h-14',
        'border-b border-border/60 bg-background/95 shadow-[0_1px_0_hsl(var(--border)/0.35)]',
        'backdrop-blur-md supports-[backdrop-filter]:bg-background/85'
      )}
    >
      <div
        className={cn(
          'flex h-full items-center gap-3',
          onboardingShellRowClass({ reserveRail: true })
        )}
      >
        <TrainingFlowBackButton
          onBack={() => {
            if (pathname === '/onboarding') {
              router.push('/');
              return;
            }
            router.back();
          }}
          ariaLabel="Back"
        />
        <span className="truncate text-sm font-semibold tracking-tight text-foreground/95">
          Onboarding
        </span>
      </div>
    </header>
  );
}
