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
    <nav className={cn('space-y-0', className)} aria-label="Sections">
      <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Sections</p>
      <ul className="space-y-1">
        {items.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => onSelect(s.key)}
                className={cn(
                  'flex w-full items-start gap-3 border-l-2 py-2.5 pl-3 text-left transition-colors',
                  'shadow-none outline-none ring-0',
                  'transition-[background-color,border-color,color,opacity] duration-150',
                  'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  s.active ? 'border-primary bg-muted/50 dark:bg-muted/30' : 'border-transparent hover:bg-muted/80 dark:hover:bg-muted/40',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                    s.done ? 'bg-success/20 text-success' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
                    {s.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{s.short}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
