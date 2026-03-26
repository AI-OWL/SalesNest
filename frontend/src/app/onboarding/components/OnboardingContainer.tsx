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
      className="w-full max-w-2xl rounded-2xl border p-8 shadow-card"
      style={{
        background: 'var(--sn-bg-card)',
        borderColor: 'var(--sn-border)',
      }}
    >
      {(title || subtitle) && (
        <div className="mb-6 text-center">
          {title && (
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: 'var(--sn-text-1)' }}
            >
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="text-sm mt-1" style={{ color: 'var(--sn-text-2)' }}>
              {subtitle}
            </p>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
