import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function SectionLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-3 flex items-center gap-2.5', className)}>
      <span
        className="h-3 w-0.5 shrink-0 rounded-full bg-[var(--sn-red)]"
        aria-hidden
      />
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {children}
      </p>
    </div>
  );
}
