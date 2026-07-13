'use client';

import Link from 'next/link';
import { Clock, Loader2, Search, UserPlus, Users } from 'lucide-react';

type CourseAssignEmptyStateProps = {
  variant: 'loading' | 'error' | 'empty' | 'search';
  pendingInviteCount?: number;
  onRetry?: () => void;
};

export function CourseAssignEmptyState({
  variant,
  pendingInviteCount = 0,
  onRetry,
}: CourseAssignEmptyStateProps) {
  if (variant === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-14">
        <Loader2 className="size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
        <p className="text-[13px] text-[color:var(--t2)]">Loading your team…</p>
      </div>
    );
  }

  if (variant === 'error') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
        <p className="text-[14px] font-medium text-[color:var(--t1)]">Couldn&apos;t load your team</p>
        <p className="max-w-[280px] text-[13px] leading-relaxed text-[color:var(--t2)]">
          Check your connection and try again.
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="text-[13px] font-medium text-[color:var(--blue)] hover:underline"
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  if (variant === 'search') {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
        <Search className="size-5 text-[color:var(--t3)]" aria-hidden />
        <p className="text-[14px] font-medium text-[color:var(--t1)]">No matches</p>
        <p className="text-[13px] text-[color:var(--t2)]">Try a different name or clear the search.</p>
      </div>
    );
  }

  const hasPending = pendingInviteCount > 0;

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--s4)] text-[color:var(--t2)]">
        {hasPending ? <Clock className="size-4" aria-hidden /> : <Users className="size-4" aria-hidden />}
      </span>
      <div>
        <p className="text-[14px] font-medium text-[color:var(--t1)]">
          {hasPending ? 'Waiting for teammates to join' : 'No reps on your roster yet'}
        </p>
        <p className="mt-1 max-w-[300px] text-[13px] leading-relaxed text-[color:var(--t2)]">
          {hasPending
            ? `You have ${pendingInviteCount} pending invite${pendingInviteCount !== 1 ? 's' : ''}. If someone already joined, use Retry to refresh your roster.`
            : 'Invite sales reps to your workspace before assigning this course.'}
        </p>
      </div>
      <Link
        href="/team/invite"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
      >
        <UserPlus className="size-3.5" aria-hidden />
        {hasPending ? 'Manage invites' : 'Invite team'}
      </Link>
    </div>
  );
}
