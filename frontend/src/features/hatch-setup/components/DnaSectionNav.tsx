'use client';

import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DnaSectionItem {
  key: string;
  label: string;
  short: string;
  icon: LucideIcon;
  done: boolean;
  active: boolean;
}

export function DnaSectionNav({
  items,
  onSelect,
  className,
}: {
  items: DnaSectionItem[];
  onSelect: (key: string) => void;
  className?: string;
}) {
  return (
    <nav className={cn('w-full max-w-[200px] space-y-0', className)} aria-label="Sections">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Sections</p>
      <ul className="space-y-0.5">
        {items.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => onSelect(s.key)}
                className={cn(
                  'flex w-full items-start gap-2.5 border-l-2 py-2.5 pl-3 text-left transition-colors',
                  'shadow-none outline-none ring-0',
                  'duration-150 transition-[background-color,border-color]',
                  'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  s.active
                    ? 'border-violet-500/70 bg-violet-500/[0.07] dark:border-violet-400/60 dark:bg-violet-950/35'
                    : 'border-transparent hover:bg-muted/60',
                )}
              >
                <span className="mt-0.5 flex w-5 shrink-0 justify-center" aria-hidden>
                  {s.done ? (
                    <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-emerald-500/45 bg-emerald-500/15">
                      <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.75} />
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold tabular-nums text-violet-800 dark:text-violet-300/70">
                      {i + 1}
                    </span>
                  )}
                </span>
                <Icon
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0',
                    s.active ? 'text-violet-700 dark:text-violet-300' : 'text-muted-foreground opacity-80',
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{s.label}</span>
                  <span className="mt-0.5 block text-[13px] font-normal leading-snug text-muted-foreground">
                    {s.short}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
