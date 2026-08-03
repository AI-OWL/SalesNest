'use client';

import { BookOpen, MoreHorizontal, Trash2, Trophy, UserCog, UserRound } from 'lucide-react';
import type { TeamMember } from '@/features/settings/api';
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
  /** Label for the primary view action , "View profile" for reps, "View member" for leaders. */
  viewLabel?: string;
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
  const hasAdmin = onChangeRole != null || onRemove != null;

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
            {(onViewRankings || onAssignTraining) && (onChangeRole || onRemove) ? (
              <DropdownMenuSeparator className="bg-[color:var(--line2)]" />
            ) : null}
            {onChangeRole ? (
              <DropdownMenuItem onClick={onChangeRole} className={teamMenuItemClass}>
                <UserCog className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                Change role
              </DropdownMenuItem>
            ) : null}
            {onRemove ? (
              <DropdownMenuItem onClick={onRemove} className={teamMenuItemDestructiveClass}>
                <Trash2 className="size-3.5" aria-hidden />
                Remove from team
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ViewMemberButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] px-3 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25"
    >
      <UserRound className="size-3.5 opacity-80" aria-hidden />
      {label}
    </button>
  );
}

export function TeamMemberRowActions({
  member,
  actorRole,
  isFlagged: _isFlagged = false,
  needsCoaching: _needsCoaching = false,
  onViewProfile,
  viewLabel,
  onViewRankings,
  onAssignTraining,
  onChangeRole,
  onRemove,
}: TeamMemberRowActionsProps) {
  const isRep = isRepRole(member.role);
  const hasRepActions = isRep && !member.is_current_user;
  const canManage = canManageMember(actorRole, member);
  const showChangeRole = canManage && onChangeRole != null;
  const showRemove = canManage && onRemove != null;
  const showAdminMenu = showChangeRole || showRemove;
  const resolvedViewLabel = viewLabel ?? (isRep ? 'View profile' : 'View member');
  // _isFlagged / _needsCoaching retained for call-site compatibility; status color is on the badge.

  // Leaders / self: show View member + Change role / Remove when handlers exist.
  // FLAG: "Manage permissions" is not a product feature , not offered here.
  if (!hasRepActions) {
    if (!onViewProfile && !showAdminMenu) {
      return null;
    }
    return (
      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {onViewProfile ? (
          <ViewMemberButton label={resolvedViewLabel} onClick={onViewProfile} />
        ) : null}
        {showAdminMenu ? (
          <TeamMemberMoreMenu
            member={member}
            onChangeRole={showChangeRole ? onChangeRole : undefined}
            onRemove={showRemove ? onRemove : undefined}
          />
        ) : null}
      </div>
    );
  }

  const hasMoreMenu = Boolean(onViewRankings || onAssignTraining || showAdminMenu);

  return (
    <div
      className="flex items-center justify-end gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {onViewProfile ? (
        <ViewMemberButton label={resolvedViewLabel} onClick={onViewProfile} />
      ) : null}

      {hasMoreMenu ? (
        <TeamMemberMoreMenu
          member={member}
          onViewRankings={onViewRankings}
          onAssignTraining={onAssignTraining}
          onChangeRole={showChangeRole ? onChangeRole : undefined}
          onRemove={showRemove ? onRemove : undefined}
        />
      ) : null}
    </div>
  );
}
