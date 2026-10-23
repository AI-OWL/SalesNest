import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type MarkerProps = {
  variant?: 'separator' | 'default';
  className?: string;
  children?: ReactNode;
};

export function Marker({ variant = 'default', className, children }: MarkerProps) {
  if (variant === 'separator') {
    return (
      <div className={cn('flex items-center gap-3', className)} role="presentation">
        <span className="h-px flex-1 bg-border" aria-hidden />
        {children}
        <span className="h-px flex-1 bg-border" aria-hidden />
      </div>
    );
  }
  return <div className={className}>{children}</div>;
}

export function MarkerContent({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      className={cn(
        'shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground',
        className,
      )}
    >
      {children}
    </span>
  );
}
