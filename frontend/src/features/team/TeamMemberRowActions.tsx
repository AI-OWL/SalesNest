'use client';

import { BookOpen, Trophy } from 'lucide-react';
import Link from 'next/link';
import type { TeamMember } from '@/features/settings/api';
import { cn } from '@/lib/utils';
import { canManageMember, isRepRole } from '@/features/team/teamMemberUtils';

type TeamMemberRowActionsProps = {
  member: TeamMember;
  actorRole: string | null | undefined;
  isFlagged?: boolean;
  needsCoaching?: boolean;
  onViewProfile?: () => void;
  onViewRankings?: () => void;
  onAssignTraining?: () => void;
};

function SecondaryAction({
  label,
  onClick,
  icon,
}: {
  label: string;
  onClick?: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1.5 text-[10px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
    >
      <span className="text-[color:var(--t3)]">{icon}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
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
}: TeamMemberRowActionsProps) {
  const isRep = isRepRole(member.role);
  const hasRepActions = isRep && !member.is_current_user;
  const showSettingsLink = canManageMember(actorRole, member) && !hasRepActions;

  if (!hasRepActions && !showSettingsLink) {
    return <span className="inline-block min-w-[7rem]" aria-hidden />;
  }

  if (showSettingsLink) {
    return (
      <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
        <Link
          href="/settings?tab=team"
          className="text-[11px] font-medium text-[color:var(--blue)] hover:underline"
        >
          Manage in settings
        </Link>
      </div>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center justify-end gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {onViewProfile && (
        <button
          type="button"
          onClick={onViewProfile}
          className={cn(
            'inline-flex items-center rounded-md px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors',
            needsCoaching || isFlagged
              ? 'border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
              : 'border border-[color:color-mix(in_oklab,var(--blue)_28%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)]',
          )}
        >
          {needsCoaching || isFlagged ? 'Needs coaching' : 'Coach'}
        </button>
      )}

      {onViewRankings && (
        <SecondaryAction label="Rankings" onClick={onViewRankings} icon={<Trophy className="size-3" />} />
      )}

      {onAssignTraining && (
        <SecondaryAction label="Assign" onClick={onAssignTraining} icon={<BookOpen className="size-3" />} />
      )}
    </div>
  );
}
