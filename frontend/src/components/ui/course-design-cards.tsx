'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  getProgramCohortCardModels,
  type CohortCardModel,
  type ProgramCohortId,
} from '@/components/ui/program-cohort-cards';
import {
  buildTrainingProgressReps,
  groupTrainingProgressByStage,
  type TeamTrainingProgressStage,
  type TrainingProgressRep,
} from '@/features/team/teamTrainingProgress';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

export type CourseDesignMember = {
  initials: string;
  alt: string;
  /** Optional Unsplash portrait (`images.unsplash.com` is allowlisted in `next.config.js`). */
  src?: string;
};

export type CourseDesignCardData = {
  id: string;
  title: string;
  description: string;
  /** Cohort headcount. */
  repCount: number;
  /** 0–100 progress for the bar. */
  progress: number;
  /** Small admin context line (e.g. reps + tertiary). */
  metaLine: string;
  members: CourseDesignMember[];
  cta: { label: string; href: string };
};

/** Stock faces for cards with few/no rep rows — known-good Unsplash crops. */
const STOCK_AVATARS = [
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=64&h=64&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=64&h=64&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&q=80',
] as const;

function membersForCard(reps: TrainingProgressRep[], cardIndex: number): CourseDesignMember[] {
  const subset = reps.slice(0, 2);
  if (subset.length >= 2) {
    return [
      { initials: subset[0]!.initials, alt: subset[0]!.name },
      { initials: subset[1]!.initials, alt: subset[1]!.name },
    ];
  }
  if (subset.length === 1) {
    return [
      { initials: subset[0]!.initials, alt: subset[0]!.name },
      {
        initials: '·',
        alt: 'Team',
        src: STOCK_AVATARS[(cardIndex + 1) % STOCK_AVATARS.length],
      },
    ];
  }
  return [
    { initials: '·', alt: 'Rep', src: STOCK_AVATARS[cardIndex % STOCK_AVATARS.length] },
    { initials: '·', alt: 'Rep', src: STOCK_AVATARS[(cardIndex + 1) % STOCK_AVATARS.length] },
  ];
}

function mapCohortModelToCourseCard(
  m: CohortCardModel,
  stageReps: TrainingProgressRep[],
  index: number,
): CourseDesignCardData {
  const metaLine = `${m.repCount} rep${m.repCount === 1 ? '' : 's'} · ${m.tertiaryLabel} ${m.tertiaryValue}`;
  return {
    id: m.id,
    title: m.title,
    description: m.subtitle,
    repCount: m.repCount,
    progress: Math.min(100, Math.max(0, Math.round(Number(m.completionPct) || 0))),
    metaLine,
    members: membersForCard(stageReps, index),
    cta: { label: m.ctaLabel, href: m.href },
  };
}

export function buildWorkspaceCourseDesignCards(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  enrolledProgress?: readonly HatchRepProgressRow[],
): CourseDesignCardData[] {
  const models = getProgramCohortCardModels(dashboard, cc, enrolledProgress);
  const groups = groupTrainingProgressByStage(buildTrainingProgressReps(enrolledProgress, cc));
  return models.map((m, i) =>
    mapCohortModelToCourseCard(m, groups[m.id as TeamTrainingProgressStage] ?? [], i),
  );
}

export function CourseDesignCard({ data }: { data: CourseDesignCardData }) {
  const p = data.progress;
  return (
    <article className="flex min-h-[268px] min-w-0 flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] sm:min-h-[276px]">
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-4">
        {/* Sole bright anchor per card — everything else stays in grey tiers */}
        <h3 className="text-sn-base font-semibold leading-tight tracking-[-0.02em] text-[color:color-mix(in_oklab\,var(--t1)_76%\,var(--t2)_24%)] sm:text-base">
          {data.title}
        </h3>
        <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sn-xs font-normal leading-relaxed text-[color:var(--t2)]">
          {data.description}
        </p>
        {/* Label + bar + value on one band (bar sits “in” the progress row) */}
        <div className="mt-5 flex flex-col gap-2">
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">
            Progress
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:color-mix(in_oklab\,var(--s4)_75%\,var(--s3)_25%)] ring-1 ring-inset ring-[color:color-mix(in_oklab\,var(--line2)_65%\,transparent)]">
              <div
                className="h-full min-w-0 rounded-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
                style={{ width: `${p}%` }}
                role="progressbar"
                aria-valuenow={p}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${data.title} progress ${p}%`}
              />
            </div>
            <span className="shrink-0 text-sn-sm font-medium tabular-nums text-[color:color-mix(in_oklab\,var(--t2)_28%\,var(--t1)_72%)]">
              {p}%
            </span>
          </div>
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-3 border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab\,var(--s3)_55%\,var(--s2)_45%)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <ul className="flex list-none -space-x-2 p-0">
            {data.members.map((m, i) => (
              <li key={i} className="relative block size-8 shrink-0 overflow-hidden rounded-full ring-2 ring-[color:var(--s2)]">
                {m.src ? (
                  <Image src={m.src} alt={m.alt} width={32} height={32} className="size-8 object-cover opacity-95" />
                ) : (
                  <span className="flex size-8 items-center justify-center bg-[color:var(--s4)] text-sn-xs font-medium text-[color:color-mix(in_oklab\,var(--t2)_20%\,var(--t1)_80%)]">
                    {m.initials}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="min-w-0 max-w-[58%] truncate text-right text-sn-xs font-normal leading-snug text-[color:var(--t2)]">{data.metaLine}</p>
        </div>
        <Link
          href={data.cta.href}
          className={cn(
            'group inline-flex w-full items-center justify-center gap-2 rounded-[9px] px-3 py-2.5 text-center text-sn-xs font-normal text-[color:var(--t2)]',
            /* Neutral base; hover = theme primary blue (same hue as --blue via --blue-h), no gray shift */
            'border-0 bg-[color:var(--s4)] transition-[background-color,color] duration-150 ease-out',
            'hover:bg-[color:var(--color-primary-hover)] hover:text-[color:var(--color-primary-text,var(--t1))]',
            'active:bg-[color:var(--color-primary-active)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
          )}
        >
          {data.cta.label}
          <ArrowRight
            className="size-3.5 shrink-0 text-[color:var(--t3)] transition-[color] duration-150 ease-out group-hover:text-[color:var(--color-primary-text,var(--t1))]"
            strokeWidth={2}
            aria-hidden
          />
        </Link>
      </div>
    </article>
  );
}

export type CourseDesignCardsRowProps = {
  items: CourseDesignCardData[];
  className?: string;
  /** Invite vs assign — based on team roster, not analytics “active” phase. */
  emptyActionPhase?: 'invite_team' | 'assign_course' | null;
};

/**
 * Course-style track row (solid surfaces, no glass) — pairs with `buildWorkspaceCourseDesignCards`.
 */
export function CourseDesignCardsRow({
  items,
  className,
  emptyActionPhase = null,
}: CourseDesignCardsRowProps) {
  const pageSize = 4;
  const [page, setPage] = useState(1);
  const hasRepGroupingData = items.some((d) => d.repCount > 0);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const emptyCopy = emptyActionPhase
    ? emptyActionPhase === 'invite_team'
      ? workspaceEmptyStateCopy('invite_team')
      : workspaceEmptyStateCopy('assign_course')
    : null;
  return (
    <section aria-label="Team training progress" className={cn('w-full min-w-0 pt-5 sm:pt-8', className)}>
      <header className="mb-3">
        <p className="text-sn-xs font-medium uppercase tracking-[0.12em] text-[color:var(--t3)]">
          {workspaceCopy.repProgress.eyebrow}
        </p>
        <h2 className="mt-1.5 text-sn-base font-semibold tracking-[-0.02em] text-[color:color-mix(in_oklab\,var(--t1)_76%\,var(--t2)_24%)] sm:text-sn-base">
          {workspaceCopy.repProgress.title}
        </h2>
        <p className="mt-2 max-w-[64ch] text-sn-xs leading-relaxed text-[color:var(--t2)]">
          {workspaceCopy.repProgress.sub}
        </p>
      </header>
      {hasRepGroupingData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 [grid-auto-rows:1fr] sm:grid-cols-2 lg:grid-cols-4">
            {pageItems.map((d) => (
              <CourseDesignCard key={d.id} data={d} />
            ))}
          </div>
          <DataTablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={items.length}
            itemsPerPage={pageSize}
            onPageChange={setPage}
          />
        </div>
      ) : (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            {emptyCopy?.title || workspaceCopy.repProgress.emptyTitle}
          </p>
          <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
            {emptyCopy?.description || workspaceCopy.repProgress.emptySub}
          </p>
          <WorkspaceOnboardingEmptyActions
            phase={emptyActionPhase}
            variant="repProgress"
            assignHref="/library?tab=courses"
            className="mt-4 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-2.5 [&_a]:text-sn-sm"
          />
        </div>
      )}
    </section>
  );
}

export function WorkspaceCourseDesignCards({
  dashboard,
  cc,
  enrolledProgressReps = [],
  className,
  emptyActionPhase = 'invite_team',
}: {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  className?: string;
  emptyActionPhase?: 'invite_team' | 'assign_course' | null;
}) {
  const items = useMemo(
    () => buildWorkspaceCourseDesignCards(dashboard, cc, enrolledProgressReps),
    [dashboard, cc, enrolledProgressReps],
  );
  return (
    <CourseDesignCardsRow
      items={items}
      emptyActionPhase={emptyActionPhase}
      className={className}
    />
  );
}

/** Re-export for callers that still type against legacy cohort ids. */
export type { ProgramCohortId };
