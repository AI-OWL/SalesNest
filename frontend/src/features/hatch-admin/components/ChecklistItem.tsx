'use client';

import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChecklistItemProps {
  label: string;
  completed: boolean;
  active: boolean;
  route: string;
  order: number;
}

export function ChecklistItem({
  label,
  completed,
  active,
  route,
  order,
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
          completed
            ? 'bg-success text-success-foreground'
            : active
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground',
        )}
      >
        {completed ? (
          <Check className="w-4 h-4" />
        ) : (
          order
        )}
      </div>

      {/* Label */}
      <span
        className={cn(
          'text-sm font-medium',
          completed
            ? 'text-muted-foreground line-through'
            : active
              ? 'text-foreground'
              : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
    </button>
  );
}
