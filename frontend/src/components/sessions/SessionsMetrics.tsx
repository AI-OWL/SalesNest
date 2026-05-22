'use client';

import type { ReactNode } from 'react';
import { ArrowRight, Users, Timer, ChartLineUp, WarningCircle } from '@phosphor-icons/react';
import type { SessionsPageMetrics } from '@/lib/types/sessions';

type SessionsMetricsProps = {
  metrics: SessionsPageMetrics;
  onViewNeedsSessions?: () => void;
};

export function SessionsMetrics({ metrics, onViewNeedsSessions }: SessionsMetricsProps) {
  return (
    <section aria-label="Session metrics" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label="Total sessions"
        icon={Users}
        iconChipStyle={{ background: 'var(--bt)', color: 'var(--blue)' }}
        value={String(metrics.totalSessions)}
        topBadge={`+${metrics.totalThisWeek} this week`}
        description={`All time · ${metrics.repCount} reps`}
      />
      <MetricCard
        label="Avg score"
        icon={ChartLineUp}
        iconChipStyle={{ background: 'var(--bt)', color: 'var(--blue)' }}
        value={metrics.avgScore != null ? String(metrics.avgScore) : '—'}
        topBadge={
          metrics.avgScoreDelta != null && metrics.avgScoreDelta !== 0
            ? `+${metrics.avgScoreDelta} pts`
            : null
        }
        description="vs last 7 days · target 80"
      />
      <MetricCard
        label="Avg duration"
        icon={Timer}
        iconChipStyle={{ background: 'var(--session-duration-tint)', color: 'var(--session-duration-icon)' }}
        value={metrics.avgDurationMins != null ? `${metrics.avgDurationMins}m` : '—'}
        description="Per completed session"
      />
      <MetricCard
        label="Needs coaching"
        icon={WarningCircle}
        iconChipStyle={{ background: 'var(--at)', color: 'var(--a)' }}
        value={String(metrics.needsCoaching)}
        description="Reps scored below 60 this week"
        footer={
          metrics.needsCoaching > 0 ? (
            <button
              type="button"
              onClick={onViewNeedsSessions}
              className="group mt-3 inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 transition-opacity duration-150 hover:opacity-90"
              style={{ fontSize: '11px', fontWeight: 500, letterSpacing: '-0.01em', color: 'var(--blue)' }}
            >
              View sessions
              <ArrowRight className="h-2.5 w-2.5" weight="bold" aria-hidden />
            </button>
          ) : null
        }
      />
    </section>
  );
}

function MetricCard({
  label,
  icon: Icon,
  iconChipStyle,
  value,
  topBadge,
  description,
  footer,
}: {
  label: string;
  icon: typeof Users;
  iconChipStyle: { background: string; color: string };
  value: string;
  topBadge?: string | null;
  description: string;
  footer?: ReactNode;
}) {
  return (
    <div
      className="flex min-h-0 flex-col border border-[color:var(--line2)] bg-[var(--s2)]"
      style={{ borderRadius: 'var(--r-lg)', padding: '14px 16px' }}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div
          className="flex shrink-0 items-center justify-center"
          style={{
            width: 28,
            height: 28,
            borderRadius: '7px',
            background: iconChipStyle.background,
            color: iconChipStyle.color,
          }}
        >
          <Icon className="h-[13px] w-[13px]" weight="regular" aria-hidden />
        </div>
        {topBadge ? (
          <span
            className="shrink-0 font-semibold"
            style={{
              fontSize: '10px',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'var(--bt)',
              color: 'var(--blue)',
            }}
          >
            {topBadge}
          </span>
        ) : null}
      </div>
      <p className="mb-2 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
        {label}
      </p>
      <p className="text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
        {value}
      </p>
      <div className="mt-auto pt-2">
        <p className="m-0 text-[12px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
          {description}
        </p>
        {footer}
      </div>
    </div>
  );
}
