'use client';

import Link from 'next/link';
import { ArrowRight, Award, GraduationCap, Sparkles, Users } from 'lucide-react';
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

export type ProgramCohortId = 'new_hire' | 'experienced' | 'existing';

/** Top-right sparkle — one calm accent (SalesNest blue) so the row isn’t a rainbow on dark UI. */
const COHORT_HEADER_ACCENTS: Record<ProgramCohortId, string> = {
  new_hire: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))]',
  experienced: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))]',
  existing: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))]',
}

type CohortCardModel = {
  id: ProgramCohortId;
  title: string;
  subtitle: string;
  repCount: number;
  completionPct: number;
  tertiaryLabel: string;
  tertiaryValue: string;
  footnote: string;
  icon: typeof GraduationCap;
  accent: string;
};

/** Deep-link into library module create → Company DNA flow with audience prefilled. */
export function cohortModuleCreateHref(id: ProgramCohortId): string {
  return `/library/create?cohort=${encodeURIComponent(id)}`;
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

function buildModels(dashboard: EnhancedDashboardData, cc: CommandCenterResponse): CohortCardModel[] {
  const ts = dashboard.team_stats;
  const courseTitle = dashboard.course_summary?.title?.trim();
  const pathHint = courseTitle ? `On ${courseTitle}` : 'On your program path';
  const { newHire, experienced, existing } = splitReps(cc.rep_details);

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
  ];
}

function StatBlock({
  label,
  value,
  compact,
}: {
  label: string;
  value: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p
        className={cn(
          'font-medium uppercase tracking-[0.1em] text-[color:var(--t2)]',
          compact ? 'text-[9px]' : 'text-[10px] tracking-[0.12em]',
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          'mt-0.5 truncate font-semibold tabular-nums tracking-tight text-[color:var(--t1)]',
          compact ? 'text-sm sm:text-base' : 'mt-1 text-base sm:text-lg',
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
  className?: string;
  /**
   * `panel` — right column beside skill chart: bordered shell, stacked cohorts, compact copy.
   * `standalone` — full-width band with three-column grid (legacy layout).
   */
  variant?: 'standalone' | 'panel';
};

/**
 * Three cohort tiles — new hire, experienced, existing reps — with a clear path to create a module for each group.
 */
export function ProgramCohortCards({ dashboard, cc, className, variant = 'standalone' }: ProgramCohortCardsProps) {
  const cards = useMemo(() => buildModels(dashboard, cc), [dashboard, cc]);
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
              Roughly by sessions · reps and average score per group
            </p>
          )}
        </div>
      </div>

      <div
        className={cn(
          'min-w-0',
          panel
            ? 'grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto overscroll-contain p-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4',
        )}
      >
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.id}
              className={cn(
                'flex flex-col rounded-[14px] border border-[color:var(--line2)] shadow-sm',
                'transition-[border-color,box-shadow] duration-150 hover:border-[color:color-mix(in_oklab\,var(--blue)_18%\,var(--line2))] hover:shadow-md',
                panel ? 'bg-[color:var(--s2)] p-3' : 'bg-[color:var(--s3)] p-4 sm:p-5',
              )}
            >
              <div className={cn('flex items-start justify-between gap-2', panel ? 'mb-2' : 'mb-3')}>
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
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
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[color:var(--t2)] sm:text-[12px]">
                      {c.subtitle}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                    COHORT_HEADER_ACCENTS[c.id],
                  )}
                  aria-hidden
                >
                  <Sparkles className="size-[15px]" strokeWidth={2} />
                </span>
              </div>
              <div
                className={cn(
                  'border-t border-[color:var(--line2)] pt-3',
                  panel ? 'grid grid-cols-3 gap-2 sm:gap-3' : 'grid grid-cols-2 gap-3 sm:gap-4',
                )}
              >
                <StatBlock label="Reps" value={c.repCount} compact={!panel} />
                <StatBlock label="Avg score" value={`${c.completionPct}%`} compact={!panel} />
                {panel ? <StatBlock label={c.tertiaryLabel} value={c.tertiaryValue} /> : null}
              </div>
              {panel ? (
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[color:var(--t2)]">{c.footnote}</p>
              ) : null}
              <Link
                href={cohortModuleCreateHref(c.id)}
                className={cn(
                  'group mt-3 flex w-full items-center justify-center gap-2 rounded-[10px] px-3 py-2.5',
                  'bg-[color:var(--s4)] text-[12px] font-semibold text-[color:var(--t1)]',
                  'border border-[color:var(--line2)] transition-[background-color,box-shadow,transform,border-color] duration-200',
                  'hover:border-[color:color-mix(in_oklab\,var(--blue)_25%\,var(--line2))] hover:bg-[color:color-mix(in_oklab\,var(--blue)_08%\,var(--s4))]',
                  'active:scale-[0.99] motion-reduce:active:scale-100',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
                )}
                aria-label={`Start a training module tailored for ${c.title}`}
              >
                <Sparkles className="size-3.5 shrink-0 text-[color:var(--blue)] opacity-90" strokeWidth={2} aria-hidden />
                <span>Start module</span>
                <ArrowRight
                  className="size-3.5 shrink-0 text-[color:var(--t3)] transition-[transform,opacity] duration-200 group-hover:translate-x-0.5 group-hover:text-[color:var(--t2)] group-hover:opacity-100 opacity-70"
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
