'use client';

import { Bookmark, Flame, Lightbulb, Shield, type LucideIcon } from 'lucide-react';
import { flockCopy } from '@/lib/wording/flock';
import { addReaction, removeReaction, type ReactionCounts } from '@/features/deal-feed/api';
import { useOptimisticToggle } from '@/features/deal-feed/useOptimisticToggle';
import { cn } from '@/lib/utils';

export type MarkKind = 'fire' | 'clutch' | 'learned' | 'save';

const MARKS: { id: MarkKind; icon: LucideIcon; tone: string; soft: string; selfAllowed: boolean }[] = [
  { id: 'fire', icon: Flame, tone: 'text-[#f97316]', soft: 'group-hover/mark:bg-[#f97316]/10', selfAllowed: false },
  { id: 'clutch', icon: Shield, tone: 'text-[color:var(--blue)]', soft: 'group-hover/mark:bg-[color:var(--bt)]', selfAllowed: false },
  { id: 'learned', icon: Lightbulb, tone: 'text-[#eab308]', soft: 'group-hover/mark:bg-[#eab308]/10', selfAllowed: false },
  { id: 'save', icon: Bookmark, tone: 'text-[color:var(--blue)]', soft: 'group-hover/mark:bg-[color:var(--bt)]', selfAllowed: true },
];

/** Fire, Clutch, Learned, and Save. Each mark flips at once and rolls back with a message if the server says no. */
export function ReactionBar({
  dropId,
  counts,
  mine,
  disabled,
  own,
  onSaved,
}: {
  dropId: string;
  counts: ReactionCounts;
  mine: string[];
  disabled?: boolean;
  own?: boolean;
  onSaved?: () => void;
}) {
  return (
    <div className="-ml-2 flex flex-wrap items-center gap-1">
      {MARKS.map((mark) => (
        <MarkButton
          key={mark.id}
          dropId={dropId}
          mark={mark}
          active={mine.includes(mark.id)}
          count={mark.id === 'save' ? 0 : counts[mark.id] || 0}
          disabled={disabled}
          blockedOwn={Boolean(own) && !mark.selfAllowed}
          onSaved={onSaved}
        />
      ))}
    </div>
  );
}

function MarkButton({
  dropId,
  mark,
  active,
  count,
  disabled,
  blockedOwn,
  onSaved,
}: {
  dropId: string;
  mark: (typeof MARKS)[number];
  active: boolean;
  count: number;
  disabled?: boolean;
  blockedOwn: boolean;
  onSaved?: () => void;
}) {
  const toggle = useOptimisticToggle({
    active,
    count,
    run: (next) => (next ? addReaction(dropId, mark.id) : removeReaction(dropId, mark.id)),
    onSaved,
    failedMessage: flockCopy.markFailed,
  });
  const Icon = mark.icon;
  const label = flockCopy.reactions[mark.id];
  const title = blockedOwn ? flockCopy.markOwnBlocked : toggle.error || label;
  return (
    <button
      type="button"
      className={cn(
        'group/mark relative z-10 inline-flex items-center gap-1 rounded-full pr-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        toggle.active ? cn(mark.tone, 'font-semibold') : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
        toggle.error && 'text-[color:var(--r)]',
      )}
      aria-pressed={toggle.active}
      aria-label={label}
      title={title}
      disabled={disabled || blockedOwn || toggle.pending}
      onClick={(event) => {
        event.stopPropagation();
        void toggle.toggle();
      }}
    >
      <span className={cn('rounded-full p-2 transition-colors', mark.soft)}>
        <Icon className={cn('size-[18px]', toggle.active && 'fill-current')} aria-hidden />
      </span>
      <span>{toggle.error ? flockCopy.retry : label}</span>
      {mark.id !== 'save' && toggle.count ? <span className="tabular-nums">{toggle.count}</span> : null}
      {toggle.error ? (
        <span role="alert" className="sr-only">
          {toggle.error}
        </span>
      ) : null}
    </button>
  );
}
