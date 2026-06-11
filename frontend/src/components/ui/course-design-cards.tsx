'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';

import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, RepDetail } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  cohortModuleCreateHref,
  getProgramCohortCardModels,
  type CohortCardModel,
  type DraftModuleStats,
  type ProgramCohortId,
} from '@/components/ui/program-cohort-cards';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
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
  /** Cohort headcount (drafts typically 0). */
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

function splitRepsForMembers(reps: RepDetail[], id: ProgramCohortId): RepDetail[] {
  const newHire: RepDetail[] = [];
  const experienced: RepDetail[] = [];
  const existing: RepDetail[] = [];
  for (const r of reps) {
    const n = r.sessionsCount;
    if (n < 5) newHire.push(r);
    else if (n < 18) experienced.push(r);
    else existing.push(r);
  }
  if (id === 'new_hire') return newHire;
  if (id === 'experienced') return experienced;
  if (id === 'existing') return existing;
  return [];
}

function membersForCard(reps: RepDetail[], id: ProgramCohortId, cardIndex: number): CourseDesignMember[] {
  if (id === 'drafts') {
    const a = STOCK_AVATARS[cardIndex % STOCK_AVATARS.length]!;
    const b = STOCK_AVATARS[(cardIndex + 2) % STOCK_AVATARS.length]!;
    return [
      { initials: '·', alt: 'Collaborator', src: a },
      { initials: '·', alt: 'Collaborator', src: b },
    ];
  }
  const subset = splitRepsForMembers(reps, id).slice(0, 2);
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

function mapCohortModelToCourseCard(m: CohortCardModel, reps: RepDetail[], index: number): CourseDesignCardData {
  const id = m.id as ProgramCohortId;
  const metaLine = `${m.repCount} rep${m.repCount === 1 ? '' : 's'} · ${m.tertiaryLabel} ${m.tertiaryValue}`;
  const ctaLabel = id === 'drafts' ? 'Open drafts' : 'Start module';
  return {
    id: m.id,
    title: m.title,
    description: m.subtitle,
    repCount: m.repCount,
    progress: Math.min(100, Math.max(0, Math.round(Number(m.completionPct) || 0))),
    metaLine,
    members: membersForCard(reps, id, index),
    cta: { label: ctaLabel, href: cohortModuleCreateHref(id) },
  };
}

export function buildWorkspaceCourseDesignCards(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  draftStats: DraftModuleStats,
): CourseDesignCardData[] {
  const models = getProgramCohortCardModels(dashboard, cc, draftStats);
  return models.map((m, i) => mapCohortModelToCourseCard(m, cc.rep_details ?? [], i));
}

export function CourseDesignCard({ data }: { data: CourseDesignCardData }) {
  const p = data.progress;
  return (
    <article className="flex min-h-[268px] min-w-0 flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] sm:min-h-[276px]">
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-4">
        {/* Sole bright anchor per card — everything else stays in grey tiers */}
        <h3 className="text-[15px] font-semibold leading-tight tracking-[-0.02em] text-[color:color-mix(in_oklab\,var(--t1)_76%\,var(--t2)_24%)] sm:text-base">
          {data.title}
        </h3>
        <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-[12px] font-normal leading-relaxed text-[color:var(--t2)]">
          {data.description}
        </p>
        {/* Label + bar + value on one band (bar sits “in” the progress row) */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <span className="shrink-0 text-[10px] font-medium uppercase tracking-[0.1em] text-[color:var(--t3)]">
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
            <span className="shrink-0 text-[13px] font-medium tabular-nums text-[color:color-mix(in_oklab\,var(--t2)_28%\,var(--t1)_72%)]">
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
                  <span className="flex size-8 items-center justify-center bg-[color:var(--s4)] text-[11px] font-medium text-[color:color-mix(in_oklab\,var(--t2)_20%\,var(--t1)_80%)]">
                    {m.initials}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="min-w-0 max-w-[58%] truncate text-right text-[11px] font-normal leading-snug text-[color:var(--t2)]">{data.metaLine}</p>
        </div>
        <Link
          href={data.cta.href}
          className={cn(
            'group inline-flex w-full items-center justify-center gap-2 rounded-[9px] px-3 py-2.5 text-center text-[12px] font-normal text-[color:var(--t2)]',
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
  onboardingReady?: boolean;
};

/**
 * Course-style track row (solid surfaces, no glass) — pairs with `buildWorkspaceCourseDesignCards`.
 */
export function CourseDesignCardsRow({
  items,
  className,
  emptyActionPhase = null,
  onboardingReady = false,
}: CourseDesignCardsRowProps) {
  const hasRepGroupingData = items.some((d) => d.id !== 'drafts' && d.repCount > 0);
  const emptyCopy =
    onboardingReady && emptyActionPhase
      ? emptyActionPhase === 'invite_team'
        ? workspaceEmptyStateCopy('invite_team')
        : workspaceEmptyStateCopy('assign_course')
      : null;
  return (
    <section aria-label="Rep progress and drafts" className={cn('min-w-0 pt-5 sm:pt-8', className)}>
      <header className="mb-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[color:var(--t3)]">
          {workspaceCopy.repProgress.eyebrow}
        </p>
        <h2 className="mt-1.5 text-[14px] font-semibold tracking-[-0.02em] text-[color:color-mix(in_oklab\,var(--t1)_76%\,var(--t2)_24%)] sm:text-[15px]">
          {workspaceCopy.repProgress.title}
        </h2>
        <p className="mt-2 max-w-[64ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
          {workspaceCopy.repProgress.sub}
        </p>
      </header>
      {hasRepGroupingData ? (
        <div className="grid grid-cols-1 gap-4 [grid-auto-rows:1fr] sm:grid-cols-2 lg:grid-cols-4">
          {items.map((d) => (
            <CourseDesignCard key={d.id} data={d} />
          ))}
        </div>
      ) : (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">
            {emptyCopy?.title || workspaceCopy.repProgress.emptyTitle}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {emptyCopy?.description || workspaceCopy.repProgress.emptySub}
          </p>
          <WorkspaceOnboardingEmptyActions
            phase={emptyActionPhase}
            loading={!onboardingReady}
            variant="repProgress"
            assignHref="/library?tab=courses"
            className="mt-4 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-2.5 [&_a]:text-[13px]"
          />
        </div>
      )}
    </section>
  );
}

export function WorkspaceCourseDesignCards({
  dashboard,
  cc,
  draftStats,
  className,
}: {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  draftStats: DraftModuleStats;
  className?: string;
}) {
  const items = useMemo(
    () => buildWorkspaceCourseDesignCards(dashboard, cc, draftStats),
    [dashboard, cc, draftStats],
  );
  const { repProgressActionPhase, onboardingReady } = useWorkspaceOnboardingPhase({
    totalEnrolled: dashboard.team_stats.total_enrolled,
    moduleCount: dashboard.course_summary.module_count,
    hasRepAnalyticsData: items.some((d) => d.id !== 'drafts' && d.repCount > 0),
  });
  return (
    <CourseDesignCardsRow
      items={items}
      emptyActionPhase={repProgressActionPhase}
      onboardingReady={onboardingReady}
      className={className}
    />
  );
}
