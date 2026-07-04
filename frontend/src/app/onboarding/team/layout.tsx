'use client';

import { usePathname } from 'next/navigation';
import { OnboardingProgressBar } from '../components/OnboardingProgressBar';
import { OnboardingProgressSticky } from '../components/OnboardingProgressSticky';
import { OnboardingContainer } from '../components/OnboardingContainer';

const LEGACY_STEP: Record<string, number> = {
  complete: 7,
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const segment = pathname.split('/').pop() || '';
  const unified =
    pathname === '/onboarding/team' || (pathname.split('?')[0] ?? '') === '/onboarding/team/review';
  const step = LEGACY_STEP[segment] ?? 1;

  if (unified) {
    return <div className="flex min-h-[100dvh] w-full flex-col bg-background">{children}</div>;
  }

  return (
    <>
      <OnboardingProgressSticky>
        <OnboardingProgressBar currentStep={step} totalSteps={7} pathLabel="Team Setup" />
      </OnboardingProgressSticky>
      <div className="flex flex-1 items-center justify-center px-4 pb-8 pt-8 md:pt-10">
        <OnboardingContainer title="Team Setup" subtitle="Set up your sales team">
          {children}
        </OnboardingContainer>
      </div>
    </>
  );
}
