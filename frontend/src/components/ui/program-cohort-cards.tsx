'use client';

import Link from 'next/link';
import { ArrowRight, Award, BadgeCheck, GraduationCap, Info, TrendingUp, type LucideIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  avgScoreForProgressReps,
  avgSessionsForProgressReps,
  buildTrainingProgressReps,
  groupTrainingProgressByStage,
  teamTrainingProgressHref,
  TEAM_CERTIFICATION_SCORE_THRESHOLD,
  type TeamTrainingProgressStage,
  type TrainingProgressRep,
} from '@/features/team/teamTrainingProgress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type ProgramCohortId = TeamTrainingProgressStage;

export type CohortCardModel = {
  id: ProgramCohortId;
  title: string;
  subtitle: string;
  repCount: number;
  completionPct: number;
  tertiaryLabel: string;
  tertiaryValue: string;
  footnote: string;
  icon: LucideIcon;
  accent: string;
  ctaLabel: string;
  href: string;
};

/** @deprecated Drafts belong in Library (`/library?tab=drafts`) — kept for type imports only. */
export type DraftModuleStats = {
  count: number;
  avgCompletionPct: number;
  inReviewCount: number;
};

/** Deep-link into Team roster filtered to this progress stage. */
export function cohortModuleCreateHref(id: ProgramCohortId): string {
  return teamTrainingProgressHref(id);
}

const STAGE_META: Record<
  TeamTrainingProgressStage,
  {
    title: string;
    subtitle: string;
    footnote: string;
    ctaLabel: string;
    icon: LucideIcon;
    tertiaryLabel: string;
  }
> = {
  getting_started: {
    title: 'Getting started',
    subtitle: "Assigned but haven't started practicing yet",
    footnote: 'New assignments and reps still waiting on their first practice.',
    ctaLabel: 'View reps',
    icon: GraduationCap,
    tertiaryLabel: 'Avg sessions',
  },
  developing: {
    title: 'Developing',
    subtitle: 'Practicing but below the certification standard',
    footnote: `Below ${TEAM_CERTIFICATION_SCORE_THRESHOLD}+ avg score readiness, or stalled mid-path.`,
    ctaLabel: 'Review progress',
    icon: TrendingUp,
    tertiaryLabel: 'Avg sessions',
  },
  ready_to_certify: {
    title: 'Ready to certify',
    subtitle: 'Meeting the required score and activity criteria',
    footnote: `Active with ≥${TEAM_CERTIFICATION_SCORE_THRESHOLD} avg score — not yet certified.`,
    ctaLabel: 'Review readiness',
    icon: Award,
    tertiaryLabel: 'Avg sessions',
  },
  certified: {
    title: 'Certified',
    subtitle: 'Passed all assigned certification requirements',
    footnote: 'Graduated / completed the assigned certification path.',
    ctaLabel: 'View certified reps',
    icon: BadgeCheck,
    tertiaryLabel: 'Avg sessions',
  },
};

function cardFromStage(
  stage: TeamTrainingProgressStage,
  reps: TrainingProgressRep[],
): CohortCardModel {
  const meta = STAGE_META[stage];
  return {
    id: stage,
    title: meta.title,
    subtitle: meta.subtitle,
    repCount: reps.length,
    completionPct: avgScoreForProgressReps(reps),
    tertiaryLabel: meta.tertiaryLabel,
    tertiaryValue: reps.length ? String(avgSessionsForProgressReps(reps)) : '0',
    footnote: meta.footnote,
    icon: meta.icon,
    accent: 'text-[color:var(--blue)]',
    ctaLabel: meta.ctaLabel,
    href: teamTrainingProgressHref(stage),
  };
}

/**
 * Four team-training-progress cards — stages derived from {@link getRepStatus} via
 * {@link buildTrainingProgressReps}. Drafts are not included (Library owns drafts).
 */
export function getProgramCohortCardModels(
  _dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  enrolledProgress?: readonly HatchRepProgressRow[],
): CohortCardModel[] {
  const reps = buildTrainingProgressReps(enrolledProgress, cc);
  const groups = groupTrainingProgressByStage(reps);

  return (
    [
      'getting_started',
      'developing',
      'ready_to_certify',
      'certified',
    ] as const
  ).map((stage) => cardFromStage(stage, groups[stage]));
}

function StatBlock({
  label,
  value,
  compact,
  centered,
}: {
  label: string;
  value: ReactNode;
  compact?: boolean;
  centered?: boolean;
}) {
  return (
    <div className={cn('min-w-0', centered && 'text-center')}>
      <p
        className={cn(
          'font-medium uppercase tracking-[0.1em] text-[color:var(--t2)]',
          compact ? 'text-[9px]' : 'text-sn-xs tracking-[0.12em]',
          centered && 'px-0.5',
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          'mt-1 font-semibold tabular-nums tracking-tight text-[color:var(--t1)]',
          compact ? 'text-sm sm:text-base' : 'text-sn-base sm:text-base',
          centered ? 'truncate px-0.5' : 'truncate',
        )}
      >
        {value}
      </p>
    </div>
  );
}

export type ProgramCohortCardsProps = {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  className?: string;
  /**
   * `panel` — right column beside skill chart: bordered shell, stacked cohorts, compact copy.
   * `standalone` — full-width band with four-column grid on large screens.
   */
  variant?: 'standalone' | 'panel';
};

/** Team training progress tiles — each CTA filters the Team roster to that stage. */
export function ProgramCohortCards({
  dashboard,
  cc,
  enrolledProgressReps = [],
  className,
  variant = 'standalone',
}: ProgramCohortCardsProps) {
  const cards = useMemo(
    () => getProgramCohortCardModels(dashboard, cc, enrolledProgressReps),
    [dashboard, cc, enrolledProgressReps],
  );
  const panel = variant === 'panel';

  return (
    <section
      aria-label="Team training progress"
      className={cn(
        'min-w-0',
        panel &&
          'flex h-full min-h-0 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
        className,
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-end justify-between gap-2 border-[color:var(--line)]',
          panel ? 'shrink-0 border-b px-4 py-3' : 'mb-2.5',
        )}
      >
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="text-sn-sm font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-sm">
            Team training progress
          </h2>
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
                  aria-label="About Team training progress"
                >
                  <Info className="size-3.5" strokeWidth={2} aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-[240px] px-2.5 py-1.5">
                <p className="text-xs leading-snug text-popover-foreground">
                  See who&apos;s getting started, actively practicing, and ready for certification.
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      <div
        className={cn(
          'min-w-0',
          panel
            ? 'grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto overscroll-contain p-3'
            : 'grid grid-cols-1 gap-3 [grid-auto-rows:1fr] sm:grid-cols-2 sm:gap-4 lg:grid-cols-4',
        )}
      >
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.id}
              className={cn(
                'flex min-h-0 min-w-0 flex-col rounded-[14px] border border-[color:var(--line2)] shadow-sm',
                'transition-[border-color,box-shadow] duration-150 hover:border-[color:color-mix(in_oklab\,var(--blue)_18%\,var(--line2))] hover:shadow-md',
                panel ? 'min-h-[220px] bg-[color:var(--s2)] p-3' : 'min-h-[268px] bg-[color:var(--s3)] p-4 sm:min-h-[276px] sm:p-5',
              )}
            >
              <div className={cn('flex shrink-0 items-start gap-2.5', panel ? 'mb-2' : 'mb-3')}>
                <span
                  className={cn(
                    'flex shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)]',
                    c.accent,
                    'size-8',
                  )}
                >
                  <Icon className="size-4" strokeWidth={2} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sn-sm font-semibold leading-tight text-[color:var(--t1)] sm:text-sn-base">
                    {c.title}
                  </p>
                  <div className={cn('mt-1', panel ? 'min-h-[2.25rem]' : 'min-h-[2.625rem] sm:min-h-[2.75rem]')}>
                    <p className="line-clamp-2 text-sn-xs leading-snug text-[color:var(--t2)] sm:text-sn-xs sm:leading-snug">
                      {c.subtitle}
                    </p>
                  </div>
                </div>
              </div>
              <div
                className={cn(
                  'shrink-0 border-t border-[color:var(--line2)] pt-4',
                  panel ? 'grid grid-cols-3 gap-2 sm:gap-3' : 'grid grid-cols-3 gap-2 sm:gap-3',
                )}
              >
                <StatBlock label="Reps" value={c.repCount} compact={!panel} centered />
                <StatBlock label="Avg score" value={`${c.completionPct}%`} compact={!panel} centered />
                <StatBlock label={c.tertiaryLabel} value={c.tertiaryValue} compact={!panel} centered />
              </div>
              {panel ? (
                <p className="mt-2 min-h-0 flex-1 line-clamp-3 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                  {c.footnote}
                </p>
              ) : (
                <div className="min-h-2 flex-1 shrink-0" aria-hidden />
              )}
              <Link
                href={c.href}
                className={cn(
                  'group mt-auto flex w-full shrink-0 items-center justify-center gap-2 rounded-[10px] px-3 py-2.5',
                  'bg-[color:var(--s4)] text-sn-xs font-semibold text-[color:var(--t1)]',
                  'border border-[color:var(--line2)] transition-[background-color,box-shadow,transform,border-color] duration-200',
                  'hover:border-[color:color-mix(in_oklab\,var(--blue)_25%\,var(--line2))] hover:bg-[color:color-mix(in_oklab\,var(--blue)_08%\,var(--s4))]',
                  'active:scale-[0.99] motion-reduce:active:scale-100',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
                )}
                aria-label={`${c.ctaLabel} — ${c.title} on Team`}
              >
                <span>{c.ctaLabel}</span>
                <ArrowRight
                  className="size-3.5 shrink-0 text-[color:var(--t2)] transition-[transform,opacity] duration-200 group-hover:translate-x-0.5 group-hover:text-[color:var(--t1)]"
                  strokeWidth={2}
                  aria-hidden
                />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
