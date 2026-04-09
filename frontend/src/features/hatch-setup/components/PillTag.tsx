'use client';

import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PillTag({
  children,
  onRemove,
  className,
}: {
  children: React.ReactNode;
  onRemove?: () => void;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[20px] border border-border bg-muted/50 px-[14px] py-2',
        'text-[13px] font-medium leading-tight text-foreground dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)]',
        className,
      )}
    >
      {children}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Remove"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
      ) : null}
    </span>
  );
}

export function PillTagGroup({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex flex-wrap gap-2', className)}>{children}</div>;
}
