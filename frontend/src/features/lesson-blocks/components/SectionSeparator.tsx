'use client';

import { cn } from '@/lib/utils';

interface SectionSeparatorProps {
  label: string;
  className?: string;
}

export function SectionSeparator({ label, className }: SectionSeparatorProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 py-4',
        className
      )}
      role="presentation"
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}
