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
      <div className={cn('flex items-center', className)} role="presentation">
        {children}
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
        'shrink-0 text-[11px] font-medium tracking-[0.04em] text-[color:var(--t3)]',
        className,
      )}
    >
      {children}
    </span>
  );
}
