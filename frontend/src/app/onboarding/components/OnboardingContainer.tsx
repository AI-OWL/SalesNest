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
      className="w-full max-w-2xl rounded-3xl border p-6 shadow-[0_18px_48px_rgba(37,56,88,0.09)] md:p-8 dark:shadow-card"
      style={{
        background: 'linear-gradient(180deg, var(--sn-bg-surface) 0%, var(--sn-bg-card) 100%)',
        borderColor: 'var(--sn-border-md)',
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
