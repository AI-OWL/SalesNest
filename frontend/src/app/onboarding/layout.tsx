import { OnboardingBackHeader } from '@/components/onboarding/OnboardingBackHeader';

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <OnboardingBackHeader />
      {children}
    </div>
  );
}
