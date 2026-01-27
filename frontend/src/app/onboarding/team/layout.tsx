'use client';

import { OnboardingContainer } from '../components/OnboardingContainer';

export default function TeamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <OnboardingContainer title="Team Setup" subtitle="Set up your sales team">
      {children}
    </OnboardingContainer>
  );
}
