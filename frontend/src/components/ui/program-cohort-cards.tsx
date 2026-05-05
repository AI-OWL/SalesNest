'use client';

import Link from 'next/link';
import { ArrowRight, Award, GraduationCap, PenLine, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, RepDetail } from '@/features/hatch-admin/types/commandCenterTypes';
import { SKILL_RADAR_DIMENSIONS } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

function repAvg(rep: RepDetail): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length,
  );
}

export type ProgramCohortId = 'new_hire' | 'experienced' | 'existing' | 'drafts';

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
};

/** Cohort cards deep-link: rep segments → create flow; drafts → Library filter. */
export function cohortModuleCreateHref(id: ProgramCohortId): string {
  if (id === 'drafts') return '/library?status=drafts'
  return `/library/create?cohort=${encodeURIComponent(id)}`
}

export type DraftModuleStats = {
  count: number
  avgCompletionPct: number
  /** Subset in `in_review` — useful admin signal beside draft-only count. */
  inReviewCount: number
}

function draftCardModel(draft: DraftModuleStats): CohortCardModel {
  const { count, avgCompletionPct, inReviewCount } = draft
  const subtitle =
    count > 0
      ? `${count === 1 ? '1 module' : `${count} modules`} · not published`
      : 'Saves here until publish'

  return {
    id: 'drafts',
    title: 'Drafts',
    subtitle,
    repCount: count,
    completionPct: avgCompletionPct,
    tertiaryLabel: 'In review',
    tertiaryValue: String(inReviewCount),
    footnote: 'Open Library to edit, assign, or publish.',
    icon: PenLine,
    accent: 'text-[color:var(--blue)]',
  }
}

function splitReps(reps: RepDetail[]): { newHire: RepDetail[]; experienced: RepDetail[]; existing: RepDetail[] } {
  const newHire: RepDetail[] = [];
  const experienced: RepDetail[] = [];
  const existing: RepDetail[] = [];
  for (const r of reps) {
    const n = r.sessionsCount;
    if (n < 5) newHire.push(r);
    else if (n < 18) experienced.push(r);
    else existing.push(r);
  }
  return { newHire, experienced, existing };
}

function avgCompletion(subset: RepDetail[]): number {
  if (!subset.length) return 0;
  return Math.round(subset.reduce((s, r) => s + repAvg(r), 0) / subset.length);
}

function avgSessions(subset: RepDetail[]): number {
  if (!subset.length) return 0;
  return Math.round(subset.reduce((s, r) => s + r.sessionsCount, 0) / subset.length);
}

/** Shared builder for cohort row UIs (grid cards or course-style cards). */
export function getProgramCohortCardModels(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  draftStats: DraftModuleStats,
): CohortCardModel[] {
  const ts = dashboard.team_stats;
  const courseTitle = dashboard.course_summary?.title?.trim();
  const pathHint = courseTitle ? `On ${courseTitle}` : 'On your program path';
  const { newHire, experienced, existing } = splitReps(cc.rep_details);
  const draftCard = draftCardModel(draftStats);

  if (cc.rep_details.length > 0) {
    const learning = cc.pipeline.learning.length;
    const newHireSubtitle =
      learning > 0 ? `About ${learning} in ramp · under 5 practice sessions` : 'Under 5 practice sessions';

    return [
      {
        id: 'new_hire',
        title: 'New hire',
        subtitle: newHireSubtitle,
        repCount: newHire.length,
        completionPct: avgCompletion(newHire),
        tertiaryLabel: 'Avg sessions',
        tertiaryValue: newHire.length ? String(avgSessions(newHire)) : '—',
        footnote: `${cc.metrics.avg_days_to_ready}d avg to first sim · milestones for this group`,
        icon: GraduationCap,
        accent: 'text-[color:var(--blue)]',
      },
      {
        id: 'experienced',
        title: 'Experienced',
        subtitle: `${cc.pipeline.simulating.length} in live sims · 5–17 sessions`,
        repCount: experienced.length,
        completionPct: avgCompletion(experienced),
        tertiaryLabel: 'Avg sessions',
        tertiaryValue: experienced.length ? String(avgSessions(experienced)) : '—',
        footnote: 'Reps past the first sims — steady practice',
        icon: Users,
        accent: 'text-[color:var(--blue)]',
      },
      {
        id: 'existing',
        title: 'Existing reps',
        subtitle: `${cc.pipeline.certified.length} certified · 18+ sessions`,
        repCount: existing.length,
        completionPct: existing.length ? avgCompletion(existing) : Math.min(100, ts.avg_progress_percent),
        tertiaryLabel: 'Avg sessions',
        tertiaryValue: existing.length ? String(avgSessions(existing)) : '—',
        footnote: `${ts.graduated} graduated · ${ts.completed} paths done`,
        icon: Award,
        accent: 'text-[color:var(--blue)]',
      },
      draftCard,
    ];
  }

  const enrolled = Math.max(0, ts.total_enrolled);
  const inProg = Math.max(0, ts.in_progress);
  const done = Math.max(0, ts.completed + ts.graduated);
  const mid = Math.max(0, enrolled - inProg - done);

  return [
    {
      id: 'new_hire',
      title: 'New hire',
      subtitle: pathHint,
      repCount: inProg || Math.max(1, Math.round(enrolled * 0.45)),
      completionPct: Math.min(100, ts.avg_progress_percent),
      tertiaryLabel: 'To first sim',
      tertiaryValue: `${cc.metrics.avg_days_to_ready}d`,
      footnote: 'Invite reps so these counts reflect real enrollments.',
      icon: GraduationCap,
      accent: 'text-[color:var(--blue)]',
    },
    {
      id: 'experienced',
      title: 'Experienced',
      subtitle: 'Mid journey on the path',
      repCount: mid || Math.max(0, Math.round(enrolled * 0.35)),
      completionPct: Math.min(100, Math.round(ts.avg_progress_percent * 0.92)),
      tertiaryLabel: 'Cohort age',
      tertiaryValue: '—',
      footnote: 'Relative depth vs new hires — updates as sessions add up.',
      icon: Users,
      accent: 'text-[color:var(--blue)]',
    },
    {
      id: 'existing',
      title: 'Existing reps',
      subtitle: 'Strong or finished learners',
      repCount: done || Math.max(0, Math.round(enrolled * 0.2)),
      completionPct: Math.min(100, Math.max(ts.avg_progress_percent, 78)),
      tertiaryLabel: 'Graduated',
      tertiaryValue: String(ts.graduated),
      footnote: `${ts.completed} paths marked complete`,
      icon: Award,
      accent: 'text-[color:var(--blue)]',
    },
    draftCard,
  ];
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
          compact ? 'text-[9px]' : 'text-[10px] tracking-[0.12em]',
          centered && 'px-0.5',
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          'mt-1 font-semibold tabular-nums tracking-tight text-[color:var(--t1)]',
          compact ? 'text-sm sm:text-base' : 'text-[15px] sm:text-base',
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
  /** Draft + in-review modules from Library (workspace row). */
  draftStats?: DraftModuleStats;
  className?: string;
  /**
   * `panel` — right column beside skill chart: bordered shell, stacked cohorts, compact copy.
   * `standalone` — full-width band with four-column grid on large screens.
   */
  variant?: 'standalone' | 'panel';
};

/**
 * Cohort tiles (new hire, experienced, existing) plus a Drafts tile — rep segments link to module create; drafts link to Library.
 */
export function ProgramCohortCards({
  dashboard,
  cc,
  draftStats = { count: 0, avgCompletionPct: 0, inReviewCount: 0 },
  className,
  variant = 'standalone',
}: ProgramCohortCardsProps) {
  const cards = useMemo(() => getProgramCohortCardModels(dashboard, cc, draftStats), [dashboard, cc, draftStats]);
  const panel = variant === 'panel';

  return (
    <section
      aria-label="Program cohorts"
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
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">Cohorts</p>
          <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-sm">
            How reps group
          </h2>
          {panel ? (
            <p className="mt-1.5 max-w-[56ch] text-[11px] leading-relaxed text-[color:var(--t2)]">
              By practice depth — ramp, steady practice, and senior learners.
            </p>
          ) : (
            <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
              By practice depth · rep averages per group, plus Library drafts
            </p>
          )}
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
                  <p className="truncate text-[13px] font-semibold leading-tight text-[color:var(--t1)] sm:text-[14px]">
                    {c.title}
                  </p>
                  <div className={cn('mt-1', panel ? 'min-h-[2.25rem]' : 'min-h-[2.625rem] sm:min-h-[2.75rem]')}>
                    <p className="line-clamp-2 text-[11px] leading-snug text-[color:var(--t2)] sm:text-[12px] sm:leading-snug">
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
                <StatBlock
                  label={c.id === 'drafts' ? 'Drafts' : 'Reps'}
                  value={c.repCount}
                  compact={!panel}
                  centered
                />
                <StatBlock
                  label={c.id === 'drafts' ? 'Avg progress' : 'Avg score'}
                  value={`${c.completionPct}%`}
                  compact={!panel}
                  centered
                />
                <StatBlock label={c.tertiaryLabel} value={c.tertiaryValue} compact={!panel} centered />
              </div>
              {panel ? (
                <p className="mt-2 min-h-0 flex-1 line-clamp-3 text-[11px] leading-relaxed text-[color:var(--t2)]">
                  {c.footnote}
                </p>
              ) : (
                <div className="min-h-2 flex-1 shrink-0" aria-hidden />
              )}
              <Link
                href={cohortModuleCreateHref(c.id)}
                className={cn(
                  'group mt-auto flex w-full shrink-0 items-center justify-center gap-2 rounded-[10px] px-3 py-2.5',
                  'bg-[color:var(--s4)] text-[12px] font-semibold text-[color:var(--t1)]',
                  'border border-[color:var(--line2)] transition-[background-color,box-shadow,transform,border-color] duration-200',
                  'hover:border-[color:color-mix(in_oklab\,var(--blue)_25%\,var(--line2))] hover:bg-[color:color-mix(in_oklab\,var(--blue)_08%\,var(--s4))]',
                  'active:scale-[0.99] motion-reduce:active:scale-100',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
                )}
                aria-label={
                  c.id === 'drafts'
                    ? 'Open Library filtered to draft and in-review modules'
                    : `Start a training module tailored for ${c.title}`
                }
              >
                <span>{c.id === 'drafts' ? 'Open drafts' : 'Start module'}</span>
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
