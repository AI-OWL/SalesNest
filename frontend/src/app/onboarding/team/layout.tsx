'use client';

import { usePathname } from 'next/navigation';
import { OnboardingProgressBar } from '../components/OnboardingProgressBar';
import { OnboardingContainer } from '../components/OnboardingContainer';

const STEP_MAP: Record<string, number> = {
  'step-1': 1,
  'step-2': 2,
  'step-3': 3,
  'step-4': 4,
  'hatch-decision': 5,
  'step-5': 6,
  'signup': 7,
  'complete': 7,
};

export default function TeamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const segment = pathname.split('/').pop() || '';
  const step = STEP_MAP[segment] ?? 1;

  return (
    <>
      <OnboardingProgressBar currentStep={step} totalSteps={7} pathLabel="Team Setup" />
      <div className="flex-1 flex items-center justify-center px-4 pt-8 pb-8 md:pt-10">
        <OnboardingContainer title="Team Setup" subtitle="Set up your sales team">
          {children}
        </OnboardingContainer>
      </div>
    </>
  );
}
