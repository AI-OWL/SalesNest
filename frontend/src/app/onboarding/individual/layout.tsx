'use client';

import { usePathname } from 'next/navigation';
import { OnboardingProgressBar } from '../components/OnboardingProgressBar';
import { OnboardingProgressSticky } from '../components/OnboardingProgressSticky';
import { OnboardingContainer } from '../components/OnboardingContainer';

const LEGACY_STEP: Record<string, number> = {
  'first-action': 7,
};

export default function IndividualLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const segment = pathname.split('/').pop() || '';
  const unified = pathname === '/onboarding/individual';
  const step = LEGACY_STEP[segment] ?? 1;

  if (unified) {
    // Avoid min-h-screen + flex growth that leaves a huge empty band above the global footer.
    return <div className="flex w-full flex-col bg-background">{children}</div>;
  }

  return (
    <>
      <OnboardingProgressSticky>
        <OnboardingProgressBar currentStep={step} totalSteps={7} pathLabel="Nest Setup" />
      </OnboardingProgressSticky>
      <div className="flex flex-1 items-center justify-center px-4 pb-8 pt-8 md:pt-10">
        <OnboardingContainer title="Nest Setup" subtitle="Personalize your training experience">
          {children}
        </OnboardingContainer>
      </div>
    </>
  );
}
