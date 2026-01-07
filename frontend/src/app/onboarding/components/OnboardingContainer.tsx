interface OnboardingContainerProps {
  children: React.ReactNode;
}

export function OnboardingContainer({ children }: OnboardingContainerProps) {
  return (
    <div className="w-full max-w-xl bg-surface rounded-2xl shadow-xl p-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          Welcome to SalesNest
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Let’s personalize your experience
        </p>
      </div>

      {children}
    </div>
  );
}
