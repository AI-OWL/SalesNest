'use client';

import { BookOpen, MoreHorizontal, Trash2, Trophy, UserCog, UserRound } from 'lucide-react';
import type { TeamMember } from '@/features/settings/api';
import { cn } from '@/lib/utils';
import { canManageMember, isRepRole } from '@/features/team/teamMemberUtils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type TeamMemberRowActionsProps = {
  member: TeamMember;
  actorRole: string | null | undefined;
  isFlagged?: boolean;
  needsCoaching?: boolean;
  onViewProfile?: () => void;
  onViewRankings?: () => void;
  onAssignTraining?: () => void;
  onChangeRole?: () => void;
  onRemove?: () => void;
};

const teamMenuItemClass =
  'gap-2.5 text-[13px] transition-colors data-[highlighted]:bg-[color:var(--s4)] data-[highlighted]:text-[color:var(--t1)]';

const teamMenuItemDestructiveClass =
  'gap-2.5 text-[13px] text-[#ff6b6b] transition-colors focus:text-[#ff6b6b] data-[highlighted]:bg-[color:color-mix(in_oklab,var(--r)_14%,var(--s2))] data-[highlighted]:text-[#ff6b6b]';

const iconBtnClass =
  'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25';

function TeamMemberMoreMenu({
  member,
  onViewRankings,
  onAssignTraining,
  onChangeRole,
  onRemove,
}: {
  member: TeamMember;
  onViewRankings?: () => void;
  onAssignTraining?: () => void;
  onChangeRole?: () => void;
  onRemove?: () => void;
}) {
  const hasAdmin = onChangeRole != null && onRemove != null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={iconBtnClass}
          aria-label={`More actions for ${member.full_name}`}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 border-[color:var(--line2)] bg-[color:var(--s2)]">
        {onViewRankings ? (
          <DropdownMenuItem onClick={onViewRankings} className={teamMenuItemClass}>
            <Trophy className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            View rankings
          </DropdownMenuItem>
        ) : null}
        {onAssignTraining ? (
          <DropdownMenuItem onClick={onAssignTraining} className={teamMenuItemClass}>
            <BookOpen className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            Assign training
          </DropdownMenuItem>
        ) : null}
        {hasAdmin ? (
          <>
            <DropdownMenuSeparator className="bg-[color:var(--line2)]" />
            <DropdownMenuItem onClick={onChangeRole} className={teamMenuItemClass}>
              <UserCog className="size-3.5 text-[color:var(--t3)]" aria-hidden />
              Change role
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onRemove} className={teamMenuItemDestructiveClass}>
              <Trash2 className="size-3.5" aria-hidden />
              Remove from team
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TeamMemberRowActions({
  member,
  actorRole,
  isFlagged = false,
  needsCoaching = false,
  onViewProfile,
  onViewRankings,
  onAssignTraining,
  onChangeRole,
  onRemove,
}: TeamMemberRowActionsProps) {
  const isRep = isRepRole(member.role);
  const hasRepActions = isRep && !member.is_current_user;
  const showAdminMenu =
    canManageMember(actorRole, member) && onChangeRole != null && onRemove != null;

  if (!hasRepActions && !showAdminMenu) {
    return <span className="inline-block min-w-[5rem]" aria-hidden />;
  }

  if (!hasRepActions && showAdminMenu) {
    return (
      <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
        <TeamMemberMoreMenu
          member={member}
          onChangeRole={onChangeRole}
          onRemove={onRemove}
        />
      </div>
    );
  }

  const needsAttention = needsCoaching || isFlagged;
  const hasMoreMenu = Boolean(onViewRankings || onAssignTraining || showAdminMenu);

  return (
    <div
      className="flex items-center justify-end gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {onViewProfile ? (
        <button
          type="button"
          onClick={onViewProfile}
          className={cn(
            'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25',
            needsAttention
              ? 'border border-amber-600/35 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/15'
              : 'border border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
          )}
        >
          <UserRound className="size-3.5 opacity-80" aria-hidden />
          View profile
        </button>
      ) : null}

      {hasMoreMenu ? (
        <TeamMemberMoreMenu
          member={member}
          onViewRankings={onViewRankings}
          onAssignTraining={onAssignTraining}
          onChangeRole={showAdminMenu ? onChangeRole : undefined}
          onRemove={showAdminMenu ? onRemove : undefined}
        />
      ) : null}
    </div>
  );
}
