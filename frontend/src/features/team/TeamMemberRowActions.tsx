'use client';

import { Bell, BookOpen, Mic, MoreHorizontal, Trash2, Trophy, UserCog, UserRound, type LucideIcon } from 'lucide-react';
import { FOCUS_RING, RED_TEXT } from '@/components/overview/huddleUi';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

type Props = {
  name: string;
  onViewProfile?: () => void;
  onViewRankings?: () => void;
  onAssignRoleplay?: () => void;
  onNudge?: () => void;
  onAssignTraining?: () => void;
  onChangeRole?: () => void;
  onRemove?: () => void;
};

const ITEM =
  'gap-2.5 text-[13px] transition-colors data-[highlighted]:bg-[color:var(--s4)] data-[highlighted]:text-[color:var(--t1)]';

function Item({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <DropdownMenuItem onClick={onClick} className={ITEM}>
      <Icon className="size-3.5 text-[color:var(--t3)]" aria-hidden />
      {label}
    </DropdownMenuItem>
  );
}

export function TeamMemberRowActions({ name, ...p }: Props) {
  return (
    // Non-modal so dialogs opened from here don't inherit a locked body.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`More actions for ${name}`}
          className={cn(
            'relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] data-[state=open]:bg-[color:var(--s4)] data-[state=open]:text-[color:var(--t1)]',
            FOCUS_RING,
          )}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 border-[color:var(--line2)] bg-[color:var(--s2)]">
        <Item icon={UserRound} label="View profile" onClick={p.onViewProfile} />
        <Item icon={Mic} label="Assign roleplay" onClick={p.onAssignRoleplay} />
        <Item icon={Bell} label="Send nudge" onClick={p.onNudge} />
        <Item icon={BookOpen} label="Assign training" onClick={p.onAssignTraining} />
        <Item icon={Trophy} label="View rankings" onClick={p.onViewRankings} />
        {p.onChangeRole || p.onRemove ? <DropdownMenuSeparator className="bg-[color:var(--line2)]" /> : null}
        <Item icon={UserCog} label="Change role" onClick={p.onChangeRole} />
        {p.onRemove ? (
          <DropdownMenuItem
            onClick={p.onRemove}
            className={cn('gap-2.5 text-[13px] data-[highlighted]:bg-[color:var(--rt)]', RED_TEXT, 'focus:text-[color:var(--r)]')}
          >
            <Trash2 className="size-3.5" aria-hidden />
            Remove from team
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
