interface OnboardingContainerProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export function OnboardingContainer({
  children,
  title,
  subtitle,
}: OnboardingContainerProps) {
  return (
    <div className="w-full max-w-2xl bg-card rounded-2xl border border-border shadow-elevated p-8">
      {(title || subtitle) && (
        <div className="mb-6 text-center">
          {title && (
            <h1 className="text-2xl font-bold text-foreground tracking-tight">{title}</h1>
          )}
          {subtitle && (
            <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
