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
    <div
      className="w-full max-w-2xl rounded-3xl border p-6 shadow-card md:p-8"
      style={{
        background: 'var(--sn-bg-card)',
        borderColor: 'var(--sn-border)',
      }}
    >
      {(title || subtitle) && (
        <div className="mb-7 text-center">
          {title && (
            <h1
              className="text-2xl font-bold tracking-tight md:text-3xl"
              style={{ color: 'var(--sn-text-1)' }}
            >
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="mt-2 text-sm md:text-base" style={{ color: 'var(--sn-text-2)' }}>
              {subtitle}
            </p>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
