'use client';

import Link from 'next/link';
import { ArrowRight, GraduationCap, Microphone, TrendUp, Users } from '@phosphor-icons/react';
import { HATCH_METRIC_KPI_TILE_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

export type MetricStripProps = {
  enrolled: number;
  enrolledDelta: number | null;
  avgProgressPct: number;
  sessionsThisWeek: number;
  graduated: number;
  loading?: boolean;
  /** Softer cards — no heavy border/shadow (enterprise canvas). */
  variant?: 'default' | 'flush';
};

type MetricVisual = {
  iconWrap: string;
  emptyLink: string;
  deltaPos: string;
  deltaNeg: string;
  barGradient?: string;
};

const METRIC_VISUAL: Record<'enrolled' | 'progress' | 'sessions' | 'graduated', MetricVisual> = {
  enrolled: {
    iconWrap: 'bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/25',
    emptyLink: 'text-teal-400 hover:text-teal-300 hover:underline',
    deltaPos: 'text-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-500/20',
    deltaNeg: 'text-amber-400 bg-amber-500/15 ring-1 ring-amber-500/20',
    barGradient: 'linear-gradient(90deg, rgb(20 184 166), rgb(52 211 153))',
  },
  progress: {
    iconWrap: 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/25',
    emptyLink: 'text-amber-400 hover:text-amber-300 hover:underline',
    deltaPos: 'text-amber-300 bg-amber-500/15 ring-1 ring-amber-500/20',
    deltaNeg: 'text-amber-500 bg-amber-500/10 ring-1 ring-amber-600/30',
    barGradient: 'linear-gradient(90deg, rgb(245 158 11), rgb(251 191 36))',
  },
  sessions: {
    iconWrap: 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/25',
    emptyLink: 'text-sky-400 hover:text-sky-300 hover:underline',
    deltaPos: 'text-sky-300 bg-sky-500/15 ring-1 ring-sky-500/20',
    deltaNeg: 'text-amber-400 bg-amber-500/15 ring-1 ring-amber-500/20',
    barGradient: 'linear-gradient(90deg, rgb(14 165 233), rgb(56 189 248))',
  },
  graduated: {
    iconWrap: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25',
    emptyLink: 'text-emerald-400 hover:text-emerald-300 hover:underline',
    deltaPos: 'text-emerald-300 bg-emerald-500/15 ring-1 ring-emerald-500/20',
    deltaNeg: 'text-amber-400 bg-amber-500/15 ring-1 ring-amber-500/20',
    barGradient: 'linear-gradient(90deg, rgb(16 185 129), rgb(45 212 191))',
  },
};

function MetricCard({
  icon: Icon,
  label,
  displayValue,
  formatSuffix,
  delta,
  deltaPositive,
  description,
  visual,
  flush,
  isEmpty,
  emptyCTA,
  emptyHref,
  showBar,
  barPct,
}: {
  icon: typeof Users;
  label: string;
  displayValue: string;
  formatSuffix?: string;
  delta?: string | null;
  deltaPositive?: boolean | null;
  description: string;
  visual: MetricVisual;
  flush?: boolean;
  isEmpty: boolean;
  emptyCTA?: string;
  emptyHref?: string;
  showBar?: boolean;
  barPct?: number;
}) {
  return (
    <div
      className={cn(
        flush
          ? cn(HATCH_METRIC_KPI_TILE_CLASS, '[transition-duration:var(--dur-base)]')
          : 'rounded-[var(--r-lg)] border p-5 transition-colors [transition-duration:var(--dur-base)]',
      )}
      style={
        flush
          ? undefined
          : {
              background: 'var(--bg-1)',
              borderColor: 'var(--border-1)',
              boxShadow: 'var(--shadow-card)',
            }
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-[var(--r-md)]', visual.iconWrap)}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        {!isEmpty && delta ? (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
              deltaPositive === true && visual.deltaPos,
              deltaPositive === false && visual.deltaNeg,
              deltaPositive == null && 'text-[var(--text-3)]',
            )}
            style={
              deltaPositive == null
                ? { background: 'var(--bg-2)' }
                : undefined
            }
          >
            {delta}
          </span>
        ) : null}
      </div>
      <p
        className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em]"
        style={{ color: 'var(--text-3)', fontFamily: 'var(--font-body)' }}
      >
        {label}
      </p>
      {isEmpty ? (
        <>
          <p
            className="mt-1 text-[28px] font-bold tabular-nums leading-none"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--text-3)' }}
          >
            —
          </p>
          {emptyCTA && emptyHref ? (
            <Link href={emptyHref} className={cn('mt-2 inline-flex items-center gap-1 text-[11px] font-medium', visual.emptyLink)}>
              {emptyCTA}
              <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          ) : null}
        </>
      ) : (
        <>
          <p
            className="mt-1 text-[28px] font-bold tabular-nums leading-none"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--text-0)' }}
          >
            {displayValue}
            {formatSuffix ? <span className="text-[18px] font-bold">{formatSuffix}</span> : null}
          </p>
          <p className="mt-2 text-[12px] leading-snug" style={{ color: 'var(--text-2)', fontFamily: 'var(--font-body)' }}>
            {description}
          </p>
          {showBar && typeof barPct === 'number' && visual.barGradient ? (
            <div
              className="mt-2 h-[3px] overflow-hidden rounded-full"
              style={{ background: 'var(--bdr-1, var(--border-1))' }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${Math.min(100, Math.max(0, barPct))}%`,
                  background: visual.barGradient,
                }}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function MetricStrip({
  enrolled,
  enrolledDelta,
  avgProgressPct,
  sessionsThisWeek,
  graduated,
  loading,
  variant = 'default',
}: MetricStripProps) {
  const flush = variant === 'flush';

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              'sn-skeleton-shimmer h-[148px] rounded-[var(--r-lg)]',
              flush && 'ring-1 ring-black/[0.04] dark:ring-white/[0.06]',
            )}
            style={{
              backgroundColor: flush ? 'hsl(var(--card))' : 'var(--bg-1)',
              border: flush ? 'none' : '1px solid var(--border-1)',
            }}
            aria-busy
            aria-label="Loading metrics"
          />
        ))}
      </div>
    );
  }

  const deltaLabel =
    enrolledDelta != null && enrolledDelta !== 0
      ? `${enrolledDelta > 0 ? '+' : ''}${enrolledDelta} vs prior`
      : null;

  const enrolledEmpty = enrolled === 0;
  const avgEmpty = enrolled === 0 || avgProgressPct === 0;
  const sessionsEmpty = sessionsThisWeek === 0;
  const graduatedEmpty = graduated === 0;

  return (
    <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        icon={Users}
        label="Enrolled reps"
        displayValue={String(enrolled)}
        delta={deltaLabel}
        deltaPositive={enrolledDelta != null ? enrolledDelta >= 0 : null}
        description="Active learners in cohort"
        visual={METRIC_VISUAL.enrolled}
        flush={flush}
        isEmpty={enrolledEmpty}
        emptyCTA="Invite reps to get started"
        emptyHref="/hatch/admin/invite"
      />
      <MetricCard
        icon={TrendUp}
        label="Average progress"
        displayValue={`${Math.round(avgProgressPct)}`}
        formatSuffix="%"
        description="Across all enrolled reps"
        visual={METRIC_VISUAL.progress}
        flush={flush}
        isEmpty={avgEmpty}
        emptyCTA="Enroll reps to track progress"
        emptyHref="/hatch/admin/invite"
        showBar={!avgEmpty}
        barPct={avgProgressPct}
      />
      <MetricCard
        icon={Microphone}
        label="Sessions this week"
        displayValue={String(sessionsThisWeek)}
        description="Voice practice sessions completed"
        visual={METRIC_VISUAL.sessions}
        flush={flush}
        isEmpty={sessionsEmpty}
        emptyCTA="Run first practice session"
        emptyHref="/training"
      />
      <MetricCard
        icon={GraduationCap}
        label="Graduated"
        displayValue={String(graduated)}
        description="Completed all milestones"
        visual={METRIC_VISUAL.graduated}
        flush={flush}
        isEmpty={graduatedEmpty}
        emptyCTA="First graduate coming soon"
        emptyHref="/training"
      />
    </section>
  );
}
