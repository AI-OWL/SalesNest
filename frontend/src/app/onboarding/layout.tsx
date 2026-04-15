import { OnboardingChromeHeader } from '@/components/onboarding/OnboardingChromeHeader';
import { OnboardingLayoutContent } from './OnboardingLayoutContent';

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-background">
      <OnboardingChromeHeader />
      <OnboardingLayoutContent>{children}</OnboardingLayoutContent>
    </div>
  );
}
