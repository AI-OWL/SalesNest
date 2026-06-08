'use client';

import Link from 'next/link';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

const primaryBtn =
  'inline-flex items-center justify-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90';

type WorkspaceOnboardingEmptyActionsProps = {
  phase: WorkspaceOnboardingPhase | null;
  /** Wait for roster + invites before showing invite vs assign. */
  loading?: boolean;
  className?: string;
  assignHref?: string;
  inviteHref?: string;
  createCourseHref?: string;
  /** Rep progress row: invite team → assign course only (no create-course step). */
  variant?: 'default' | 'repProgress';
};

export function WorkspaceOnboardingEmptyActions({
  phase,
  loading = false,
  className,
  assignHref = '/library?tab=courses',
  inviteHref = '/team/invite',
  createCourseHref = '/library/create',
  variant = 'default',
}: WorkspaceOnboardingEmptyActionsProps) {
  if (loading) {
    return (
      <div
        className={cn('h-10 min-w-[8.5rem] animate-pulse rounded-[8px] bg-[color:var(--s3)]', className)}
        aria-hidden
      />
    );
  }

  if (!phase || phase === 'active') return null;

  let href: string = inviteHref;
  let label: string = workspaceCopy.repProgress.inviteReps;

  if (variant === 'repProgress') {
    if (phase !== 'invite_team') {
      href = assignHref;
      label = workspaceCopy.repProgress.assignCourse;
    }
  } else if (phase === 'create_course') {
    href = createCourseHref;
    label = workspaceCopy.modulePerformance.createCourse;
  } else if (phase === 'assign_course') {
    href = assignHref;
    label = workspaceCopy.repProgress.assignCourse;
  }

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      <Link href={href} className={primaryBtn}>
        {label}
      </Link>
    </div>
  );
}
