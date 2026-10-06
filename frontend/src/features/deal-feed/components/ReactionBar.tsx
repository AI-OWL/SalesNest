'use client';

import { Bookmark, Flame, Heart, Lightbulb, Shield } from 'lucide-react';
import { flockCopy } from '@/lib/wording/flock';
import type { ReactionCounts } from '@/features/deal-feed/api';
import { cn } from '@/lib/utils';

const KINDS = [
  { id: 'fire', icon: Flame, counted: true },
  { id: 'clutch', icon: Shield, counted: true },
  { id: 'learned', icon: Lightbulb, counted: true },
  { id: 'like', icon: Heart, counted: true },
  { id: 'save', icon: Bookmark, counted: false },
] as const;

export function ReactionBar({
  counts,
  mine,
  disabled,
  kinds,
  onToggle,
}: {
  counts: ReactionCounts;
  mine: string[];
  disabled?: boolean;
  kinds?: Array<(typeof KINDS)[number]['id']>;
  onToggle: (kind: 'fire' | 'clutch' | 'learned' | 'like' | 'save') => void;
}) {
  const shown = kinds ? KINDS.filter((kind) => kinds.includes(kind.id)) : KINDS;
  return (
    <>
      {shown.map((kind) => {
        const active = mine.includes(kind.id);
        const Icon = kind.icon;
        return (
          <button
            key={kind.id}
            type="button"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm',
              active ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
            aria-pressed={active}
            aria-label={flockCopy.reactions[kind.id]}
            disabled={disabled}
            onClick={() => onToggle(kind.id)}
          >
            <Icon className="size-4" aria-hidden />
            <span>{flockCopy.reactions[kind.id]}</span>
            {kind.counted && kind.id !== 'save' ? (
              <span className="tabular-nums">{counts[kind.id] || ''}</span>
            ) : null}
          </button>
        );
      })}
    </>
  );
}
