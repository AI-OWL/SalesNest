import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Small kicker above setup headlines , restrained, not a loud brand stripe. */
export function ChapterLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'mb-0 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground sm:text-xs',
        className,
      )}
    >
      {children}
    </p>
  );
}
