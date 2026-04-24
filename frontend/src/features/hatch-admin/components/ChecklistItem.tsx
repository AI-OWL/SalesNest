'use client';

import { useRouter } from 'next/navigation';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChecklistItemProps {
  label: string;
  completed: boolean;
  active: boolean;
  route: string;
  order: number;
  /** e.g. "(optional)" for optional steps */
  badge?: string;
  /** Skipped / neutral: softer circle, not a green check */
  neutral?: boolean;
}

export function ChecklistItem({
  label,
  completed,
  active,
  route,
  order,
  badge,
  neutral,
}: ChecklistItemProps) {
  const router = useRouter();

  return (
    <button
      onClick={() => router.push(route)}
      className={cn(
        'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-left transition-colors',
        active
          ? 'bg-primary/10 border border-primary/30'
          : 'hover:bg-muted/50',
      )}
    >
      {/* Status indicator */}
      <div
        className={cn(
          'flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium transition-colors',
          completed && !neutral
            ? 'bg-success text-success-foreground'
            : neutral
              ? 'border border-border bg-muted/30 text-muted-foreground'
              : active
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground',
        )}
      >
        {completed && !neutral ? (
          <Check className="w-4 h-4" />
        ) : neutral ? (
          <Minus className="w-3.5 h-3.5" />
        ) : (
          order
        )}
      </div>

      {/* Label */}
      <span
        className={cn(
          'flex flex-1 min-w-0 items-center gap-1.5 text-left text-sm font-medium',
          completed && !neutral
            ? 'text-muted-foreground line-through'
            : active
              ? 'text-foreground'
              : 'text-muted-foreground',
        )}
      >
        <span className="truncate">{label}</span>
        {badge ? (
          <span className="shrink-0 text-[9px] font-medium uppercase text-muted-foreground/90">{badge}</span>
        ) : null}
      </span>
    </button>
  );
}
