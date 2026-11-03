'use client';

import Link from 'next/link';
import { ChevronRight, ListOrdered, Phone, Play, TrendingUp, Users } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SkillTrend } from '@/components/analytics/WeeklyIntelligencePanel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { recentSessionListTitle } from '@/features/training/recentSessionListTitle';
import { cn } from '@/lib/utils';
import { RepAnalyticsCardHeader, RepAnalyticsEmptyState, scoreTextTone } from './RepAnalyticsCards';
import { plainSkillLabel } from './repAnalyticsCopy';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';

type PersonaItem = { name: string; score: number; label: string; disc?: string };

function sessionTimeMs(row: Record<string, unknown>): number | null {
  for (const key of ['completed_at', 'started_at', 'created_at'] as const) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) {
      const time = new Date(value).getTime();
      if (!Number.isNaN(time)) return time;
    }
  }
  return null;
}

function sessionScore(row: Record<string, unknown>): number | null {
  const value = row.overall_score ?? row.score;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.round(parsed) : null;
  }
  return null;
}

function sessionTitle(row: Record<string, unknown>): string {
  const metadata =
    row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : null;
  return recentSessionListTitle({
    lead_id: typeof row.lead_id === 'string' ? row.lead_id : null,
    lead_display_name: typeof row.lead_display_name === 'string' ? row.lead_display_name : null,
    lead_source: typeof row.lead_source === 'string' ? row.lead_source : null,
    persona_name: typeof row.persona_name === 'string' ? row.persona_name : null,
    metadata,
  });
}

function personaBarColor(score: number): string {
  if (score < 65) return 'var(--a)';
  return 'var(--blue)';
}

export function RepPracticeInsights({
  sessions,
  personas,
  showRecentCalls = true,
}: {
  sessions: Record<string, unknown>[];
  personas: PersonaItem[] | null | undefined;
  showRecentCalls?: boolean;
}) {
  const scored = [...sessions]
    .map((row) => ({
      row,
      time: sessionTimeMs(row),
      score: sessionScore(row),
    }))
    .filter((item) => item.score != null);
  const recent = [...scored].sort((a, b) => (b.time ?? 0) - (a.time ?? 0)).slice(0, 5);
  const toReview = [...scored]
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0) || (b.time ?? 0) - (a.time ?? 0))
    .slice(0, 4);

  const styles = [...(personas ?? [])].sort((a, b) => b.score - a.score).slice(0, 5);

  return (
    <section aria-label="Practice insights" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {showRecentCalls ? (
      <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={Phone}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Recent calls"
          info="Your latest scored practice, newest first."
        />
        {recent.length > 0 ? (
          <ul className="space-y-2.5">
            {recent.map((item, index) => {
              const minutes =
                typeof item.row.duration_seconds === 'number' && item.row.duration_seconds > 0
                  ? Math.max(1, Math.round(item.row.duration_seconds / 60))
                  : null;
              const when =
                item.time != null
                  ? new Date(item.time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                  : 'Saved call';
              return (
                <li
                  key={String(item.row.id ?? item.row.session_id ?? index)}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{sessionTitle(item.row)}</p>
                    <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                      {when}
                      {minutes != null ? ` · ${minutes} min` : ''}
                    </p>
                  </div>
                  <span className={cn('shrink-0 text-sn-sm font-semibold tabular-nums', scoreTextTone(item.score ?? 0))}>
                    {item.score}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <RepAnalyticsEmptyState message="No scored calls yet" />
        )}
        <Link
          href="/hatch/learn/history"
          className="mt-4 inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--t1)] hover:underline"
        >
          Open history
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      ) : null}

      <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={Users}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Buyer styles"
          info="How you score with each DISC buyer you have practiced."
        />
        {styles.length > 0 ? (
          <ul className="space-y-3.5">
            {styles.map((persona) => (
              <li key={persona.disc ?? persona.name} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">{persona.name}</p>
                  <span className="shrink-0 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
                    {persona.label} · {persona.score}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, persona.score))}%`, background: personaBarColor(persona.score) }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <RepAnalyticsEmptyState message="Try more buyer styles" hint="Then you can compare them." />
        )}
      </div>

      <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={ListOrdered}
          iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
          title="Calls to review"
          info="Your lowest scored practice in this range. Open one and try that scenario again."
        />
        {toReview.length > 0 ? (
          <ul>
            {toReview.map((item, index) => {
              const id = String(item.row.id ?? item.row.session_id ?? '');
              const when =
                item.time != null
                  ? new Date(item.time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                  : null;
              return (
                <li key={id || String(index)} className="border-t border-[color:var(--line2)] first:border-t-0">
                  <Link
                    href={id ? `/hatch/learn/history/${encodeURIComponent(id)}` : '/hatch/learn/history'}
                    className="flex items-start justify-between gap-3 py-3 transition-colors hover:bg-[color:var(--s3)]/50 first:pt-1"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{sessionTitle(item.row)}</p>
                      <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{when ?? 'Saved call'}</p>
                    </div>
                    <span className={cn('shrink-0 pt-0.5 text-sn-sm font-semibold tabular-nums', scoreTextTone(item.score ?? 0))}>
                      {item.score}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-3 space-y-3">
            <RepAnalyticsEmptyState message="No scored calls yet" hint="Practice once and your lowest scores will land here." />
            <Link href="/training" className={REP_ANALYTICS_PRIMARY_BTN_CLASS}>
              <Play className="size-3.5" aria-hidden />
              Practice
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

function SkillMovementTip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { dataKey?: string | number; value?: number; color?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
      <p className="text-sn-xs font-semibold text-[color:var(--t2)]">{label}</p>
      <ul className="mt-1.5 space-y-1">
        {payload.map((item) => (
          <li key={String(item.dataKey)} className="flex items-center justify-between gap-4 text-sn-xs">
            <span className="inline-flex items-center gap-1.5 text-[color:var(--t1)]">
              <span className="size-1.5 rounded-full" style={{ background: item.color }} />
              {item.dataKey}
            </span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SKILL_LINE_COLORS = [
  'var(--blue)',
  'var(--pu)',
  'var(--g)',
  'var(--a)',
  '#60a5fa',
  '#a78bfa',
  '#34d399',
  '#fb923c',
] as const;

function skillLineColor(index: number): string {
  return SKILL_LINE_COLORS[index % SKILL_LINE_COLORS.length];
}

export function RepSkillMovement({ trends }: { trends: SkillTrend[] | null | undefined }) {
  const rows = [...(trends ?? [])]
    .filter((row) => Number.isFinite(row.this_week_avg) || Number.isFinite(row.last_week_avg))
    .map((row) => ({
      label: plainSkillLabel(row.skill_name),
      last: Math.round(row.last_week_avg),
      current: Math.round(row.this_week_avg),
      delta: row.delta,
    }))
    .sort((a, b) => b.delta - a.delta);

  if (rows.length === 0) return null;

  const points = [
    { period: 'Prior week', ...Object.fromEntries(rows.map((row) => [row.label, row.last])) },
    { period: 'This week', ...Object.fromEntries(rows.map((row) => [row.label, row.current])) },
  ];

  return (
    <section aria-label="Skill movement" className={cn(REP_ANALYTICS_CARD_SURFACE, 'h-full min-w-0', REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={TrendingUp}
        iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
        title="Skill movement"
        info="Each line is one skill, from the prior week to this week."
      />
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="period" tick={{ fontSize: 12, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} width={32} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
            <Tooltip content={<SkillMovementTip />} />
            {rows.map((row, index) => (
              <Line
                key={row.label}
                type="monotone"
                dataKey={row.label}
                stroke={skillLineColor(index)}
                strokeWidth={2.5}
                dot={{ r: 4, strokeWidth: 0, fill: skillLineColor(index) }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {rows.map((row, index) => {
          const delta = Math.round(row.delta);
          return (
            <li key={row.label} className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
              <span className="size-2 rounded-full" style={{ background: skillLineColor(index) }} />
              <span className="text-[color:var(--t1)]">{row.label}</span>
              <span className={cn('font-semibold tabular-nums', delta < 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-400')}>
                {delta > 0 ? `+${delta}` : delta}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
