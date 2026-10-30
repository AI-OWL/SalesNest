'use client';

import { Bookmark, Flame, Lightbulb, Shield, type LucideIcon } from 'lucide-react';
import { ActionButton, type ActionTone } from '@/components/ui/tweet-card';
import { flockCopy } from '@/lib/wording/flock';
import { addReaction, removeReaction, type ReactionCounts } from '@/features/deal-feed/api';
import { useOptimisticToggle } from '@/features/deal-feed/useOptimisticToggle';
import { cn } from '@/lib/utils';

export type MarkKind = 'fire' | 'clutch' | 'learned' | 'save';

const MARKS: { id: MarkKind; icon: LucideIcon; tone: ActionTone; selfAllowed: boolean }[] = [
  { id: 'fire', icon: Flame, tone: 'orange', selfAllowed: false },
  { id: 'clutch', icon: Shield, tone: 'blue', selfAllowed: false },
  { id: 'learned', icon: Lightbulb, tone: 'amber', selfAllowed: false },
  { id: 'save', icon: Bookmark, tone: 'blue', selfAllowed: true },
];

/** Fire, Clutch, Learned, and Save as icon buttons for a post's action row.
 *  Each mark flips at once and rolls back with a message if the server says no. */
export function ReactionBar({
  dropId,
  counts,
  mine,
  disabled,
  own,
  onSaved,
  only,
}: {
  dropId: string;
  counts: ReactionCounts;
  mine: string[];
  disabled?: boolean;
  own?: boolean;
  onSaved?: () => void;
  only?: MarkKind[];
}) {
  return (
    <>
      {MARKS.filter((mark) => !only || only.includes(mark.id)).map((mark) => (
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
    </>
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
  return (
    <>
      <ActionButton
        icon={<Icon className={cn('size-[18px]', toggle.active && 'fill-current', toggle.error && 'text-[color:var(--r)]')} aria-hidden />}
        count={mark.id === 'save' ? undefined : toggle.count}
        active={toggle.active}
        tone={mark.tone}
        label={label}
        title={blockedOwn ? flockCopy.markOwnBlocked : toggle.error || label}
        disabled={disabled || toggle.pending}
        locked={blockedOwn}
        onClick={(event) => {
          event.stopPropagation();
          void toggle.toggle();
        }}
      />
      {toggle.error ? (
        <span role="alert" className="sr-only">
          {toggle.error}
        </span>
      ) : null}
    </>
  );
}
