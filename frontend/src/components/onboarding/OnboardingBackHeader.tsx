'use client';

import { usePathname, useRouter } from 'next/navigation';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';

/**
 * Consistent back control for onboarding flows (landing → onboarding is not the dashboard).
 */
export function OnboardingBackHeader() {
  const router = useRouter();
  const pathname = usePathname() ?? '';

  return (
    <div className="onboarding-back-header sticky top-0 z-[60] border-b border-border/60 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3 md:px-8">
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
        <span className="text-sm text-muted-foreground">Onboarding</span>
      </div>
    </div>
  );
}
