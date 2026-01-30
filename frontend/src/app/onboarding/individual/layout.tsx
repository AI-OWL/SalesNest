'use client';

import { OnboardingContainer } from '../components/OnboardingContainer';

export default function IndividualLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <OnboardingContainer title="Nest Setup" subtitle="Personalize your training experience">
      {children}
    </OnboardingContainer>
  );
}
