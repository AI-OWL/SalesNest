import { Zap } from 'lucide-react';

interface OnboardingContainerProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export function OnboardingContainer({
  children,
  title = 'Welcome to SalesNest',
  subtitle = "Let's personalize your experience",
}: OnboardingContainerProps) {
  return (
    <div className="w-full max-w-2xl bg-surface rounded-2xl shadow-xl p-8">
      <div className="mb-6 text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-primary">
            <Zap className="h-7 w-7 text-white" />
          </div>
          <span className="text-3xl font-bold text-gradient-primary">SalesNest</span>
        </div>
        <h1 className="text-3xl font-semibold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
      </div>

      {children}
    </div>
  );
}
