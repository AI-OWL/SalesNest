'use client';

import { formatTeamInviteSummary } from '@/features/invitations/lib/inviteDisplayUtils';
import type { TeamInviteCounts } from '@/features/invitations/types/teamInviteWorkspace';

type TeamInviteInlineSummaryProps = TeamInviteCounts & {
  loading?: boolean;
};

export function TeamInviteInlineSummary({
  rosterCount,
  pendingCount,
  repCount,
  loading,
}: TeamInviteInlineSummaryProps) {
  if (loading) {
    return <div className="h-4 w-40 animate-pulse rounded bg-[color:var(--s3)]" aria-hidden />;
  }

  const parts = formatTeamInviteSummary({ rosterCount, pendingCount, repCount });

  return (
    <p className="text-[13px] text-[color:var(--t2)]">
      {parts.map((part, index) => (
        <span key={part}>
          {index > 0 ? <span className="mx-2 text-[color:var(--t3)]">·</span> : null}
          <span className={index === 0 ? 'font-medium text-[color:var(--t1)]' : undefined}>
            {part}
          </span>
        </span>
      ))}
    </p>
  );
}
