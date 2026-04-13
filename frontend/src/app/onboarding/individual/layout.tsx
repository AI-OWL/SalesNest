'use client';

import { usePathname } from 'next/navigation';
import { OnboardingProgressBar } from '../components/OnboardingProgressBar';
import { OnboardingContainer } from '../components/OnboardingContainer';

const STEP_MAP: Record<string, number> = {
  'step-0': 1,
  'step-1': 2,
  'step-2': 3,
  'step-3': 4,
  'step-4': 5,
  'step-5': 6,
  'signup': 7,
  'first-action': 7,
};

export default function IndividualLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const segment = pathname.split('/').pop() || '';
  const step = STEP_MAP[segment] ?? 1;

  return (
    <>
      <OnboardingProgressBar currentStep={step} totalSteps={7} pathLabel="Nest Setup" />
      <div className="flex-1 flex items-center justify-center px-4 pt-8 pb-8 md:pt-10">
        <OnboardingContainer title="Nest Setup" subtitle="Personalize your training experience">
          {children}
        </OnboardingContainer>
      </div>
    </>
  );
}
