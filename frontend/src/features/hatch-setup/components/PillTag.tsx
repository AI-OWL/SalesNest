'use client';

import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONE_CLASS = {
  neutral:
    'border-border/70 bg-muted/45 dark:border-white/[0.08] dark:bg-white/[0.04]',
  amber:
    'border-amber-500/45 bg-gradient-to-br from-amber-500/[0.16] via-amber-500/[0.05] to-transparent text-foreground dark:border-amber-400/40 dark:from-amber-500/22',
  sky: 'border-sky-500/45 bg-gradient-to-br from-sky-500/[0.14] via-sky-500/[0.05] to-transparent dark:border-sky-400/40 dark:from-sky-500/18',
  violet:
    'border-violet-500/45 bg-gradient-to-br from-violet-500/[0.14] via-violet-500/[0.05] to-transparent dark:border-violet-400/40 dark:from-violet-500/18',
} as const;

export type PillTagTone = keyof typeof TONE_CLASS;

export function PillTag({
  children,
  onRemove,
  className,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  onRemove?: () => void;
  className?: string;
  tone?: PillTagTone;
}) {
  return (
    <span
      className={cn(
        'group inline-flex max-w-full items-center gap-1.5 rounded-[20px] border px-[14px] py-2',
        'text-[13px] font-medium leading-tight text-foreground shadow-sm',
        TONE_CLASS[tone],
        className,
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className={cn(
            'shrink-0 rounded-full p-0.5 text-muted-foreground opacity-0 transition-opacity',
            'hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10',
            'group-hover:opacity-100 focus-visible:opacity-100',
          )}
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
