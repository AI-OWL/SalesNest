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
    <div className="w-full max-w-xl bg-surface rounded-2xl shadow-xl p-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
      </div>

      {children}
    </div>
  );
}
