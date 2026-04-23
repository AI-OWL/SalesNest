'use client';

import Link from 'next/link';
import { ArrowRight, GraduationCap, Microphone, TrendUp, Users } from '@phosphor-icons/react';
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

function MetricCard({
  icon: Icon,
  label,
  displayValue,
  formatSuffix,
  delta,
  deltaPositive,
  description,
  accentClass,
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
  accentClass: string;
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
        'rounded-[var(--r-lg)] p-5 transition-colors duration-[var(--t-base)]',
        flush ? 'border-0 bg-[var(--bg-2)]/60 dark:bg-white/[0.03]' : 'border',
      )}
      style={
        flush
          ? { background: 'var(--bg-2)', boxShadow: 'none' }
          : {
              background: 'var(--bg-1)',
              borderColor: 'var(--border-1)',
              boxShadow: 'var(--shadow-card)',
            }
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-[var(--r-md)]', accentClass)}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        {!isEmpty && delta ? (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
              deltaPositive === true && 'text-[var(--signal)]',
              deltaPositive === false && 'text-[var(--pivot)]',
              deltaPositive == null && 'text-[var(--text-3)]',
            )}
            style={{
              background:
                deltaPositive === true ? 'var(--signal-10)' : deltaPositive === false ? 'var(--pivot-10)' : 'var(--bg-2)',
            }}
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
            <Link
              href={emptyHref}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--signal)] hover:underline"
            >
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
          {showBar && typeof barPct === 'number' ? (
            <div
              className="mt-2 h-[3px] overflow-hidden rounded-full"
              style={{ background: 'var(--bdr-1, var(--border-1))' }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${Math.min(100, Math.max(0, barPct))}%`,
                  background: 'linear-gradient(90deg, var(--info), var(--signal))',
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
            className="sn-skeleton-shimmer h-[148px] rounded-[var(--r-lg)]"
            style={{
              backgroundColor: flush ? 'var(--bg-2)' : 'var(--bg-1)',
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
        accentClass="bg-[var(--signal-10)] text-[var(--signal)]"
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
        accentClass="bg-[var(--pivot-10)] text-[var(--pivot)]"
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
        accentClass="bg-[var(--info-10)] text-[var(--info)]"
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
        accentClass="bg-[var(--achieve-10)] text-[var(--achieve)]"
        flush={flush}
        isEmpty={graduatedEmpty}
        emptyCTA="First graduate coming soon"
        emptyHref="/training"
      />
    </section>
  );
}
