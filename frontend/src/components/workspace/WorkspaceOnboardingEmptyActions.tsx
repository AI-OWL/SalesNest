'use client';

import Link from 'next/link';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

const primaryBtn =
  'inline-flex items-center justify-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90';

type WorkspaceOnboardingEmptyActionsProps = {
  phase: WorkspaceOnboardingPhase;
  className?: string;
  assignHref?: string;
  inviteHref?: string;
  createCourseHref?: string;
};

export function WorkspaceOnboardingEmptyActions({
  phase,
  className,
  assignHref = '/library',
  inviteHref = '/team/invite',
  createCourseHref = '/library/create',
}: WorkspaceOnboardingEmptyActionsProps) {
  if (phase === 'active') return null;

  let href: string = inviteHref;
  let label: string = workspaceCopy.repProgress.inviteReps;

  if (phase === 'create_course') {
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
