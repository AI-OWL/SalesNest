'use client';

import Link from 'next/link';
import { ChevronRight, Headphones, ListOrdered, Phone, Play, TrendingUp } from 'lucide-react';
import { trainingPracticeHistoryPaths } from '@/features/training/trainingPracticeHistoryConfig';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SkillTrend } from '@/components/analytics/WeeklyIntelligencePanel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { recentSessionListTitle } from '@/features/training/recentSessionListTitle';
import { cn, stripHyphensAndDashes } from '@/lib/utils';
import { RepAnalyticsCardHeader, RepAnalyticsEmptyState, scoreTextTone } from './RepAnalyticsCards';
import { plainSkillLabel } from './repAnalyticsCopy';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';
import { RepBuyerStylesPanel, type BuyerStylePersona } from './RepBuyerStylesPanel';

type PersonaItem = BuyerStylePersona;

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
  const raw = recentSessionListTitle({
    lead_id: typeof row.lead_id === 'string' ? row.lead_id : null,
    lead_display_name: typeof row.lead_display_name === 'string' ? row.lead_display_name : null,
    lead_source: typeof row.lead_source === 'string' ? row.lead_source : null,
    persona_name: typeof row.persona_name === 'string' ? row.persona_name : null,
    metadata,
  });
  return stripHyphensAndDashes(raw);
}

export function RepPracticeInsights({
  sessions,
  personas,
  showRecentCalls = true,
  sessionsLoading = false,
  personasLoading = false,
}: {
  sessions: Record<string, unknown>[];
  personas: PersonaItem[] | null | undefined;
  showRecentCalls?: boolean;
  sessionsLoading?: boolean;
  personasLoading?: boolean;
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

  const historyPaths = trainingPracticeHistoryPaths('rep');
  const historyPreview = [...sessions]
    .map((row) => ({ row, time: sessionTimeMs(row), score: sessionScore(row) }))
    .filter((item) => item.time != null)
    .sort((a, b) => (b.time ?? 0) - (a.time ?? 0))
    .slice(0, 3);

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

      <RepBuyerStylesPanel
        personas={personas}
        loading={personasLoading}
        className={showRecentCalls ? undefined : 'xl:col-span-2'}
      />

      <div className="grid grid-cols-1 gap-4 xl:col-span-2 xl:grid-cols-2">
        <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD, 'min-w-0')}>
          <RepAnalyticsCardHeader
            icon={ListOrdered}
            iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
            title="Calls to review"
            subtitle="Lowest scored calls to revisit"
            info="Open a call to review feedback and try that scenario again."
          />
          {sessionsLoading ? (
            <div className="space-y-2.5" aria-busy="true" aria-label="Loading calls to review">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sn-sk h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : toReview.length > 0 ? (
            <ul className="divide-y divide-[color:var(--line2)]">
              {toReview.map((item, index) => {
                const id = String(item.row.id ?? item.row.session_id ?? '');
                const when =
                  item.time != null
                    ? new Date(item.time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    : null;
                const score = item.score ?? 0;
                return (
                  <li key={id || String(index)}>
                    <Link
                      href={id ? `${historyPaths.listHref}/${encodeURIComponent(id)}` : historyPaths.listHref}
                      className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-[color:var(--s3)]/50"
                    >
                      <span
                        className={cn(
                          'flex h-8 w-10 shrink-0 items-center justify-center rounded-lg text-sn-xs font-semibold tabular-nums',
                          score < 65
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                        )}
                      >
                        {score}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">
                          {sessionTitle(item.row)}
                        </p>
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{when ?? 'Saved call'}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-sn-xs font-medium text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]">
                        Review
                        <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="space-y-3">
              <RepAnalyticsEmptyState
                message="No scored calls yet"
                hint="Practice once and your lowest scores will land here."
              />
              <Link href="/training" className={REP_ANALYTICS_PRIMARY_BTN_CLASS}>
                <Play className="size-3.5" aria-hidden />
                Practice
              </Link>
            </div>
          )}
        </div>

        <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD, 'min-w-0')}>
          <RepAnalyticsCardHeader
            icon={Headphones}
            iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
            title="Practice history"
            subtitle={
              sessionsLoading
                ? 'Loading sessions'
                : sessions.length > 0
                  ? `${sessions.length} session${sessions.length === 1 ? '' : 's'} in range${
                      scored.length > 0 ? ` · ${scored.length} scored` : ''
                    }`
                  : 'No practice in this range yet'
            }
            info="Open the full list for transcripts, scores, and coaching."
            action={
              <Link
                href={historyPaths.listHref}
                className="inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
              >
                View all
                <ChevronRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          {sessionsLoading ? (
            <div className="space-y-2.5" aria-busy="true" aria-label="Loading practice history">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sn-sk h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : historyPreview.length > 0 ? (
            <ul className="divide-y divide-[color:var(--line2)]">
              {historyPreview.map((item, index) => {
                const id = String(item.row.id ?? item.row.session_id ?? '');
                const when =
                  item.time != null
                    ? new Date(item.time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    : 'Saved';
                const dotTone =
                  item.score == null
                    ? 'bg-[color:var(--t3)]/50'
                    : item.score < 65
                      ? 'bg-[color:var(--a)]'
                      : 'bg-[color:var(--g)]';
                return (
                  <li key={id || String(index)}>
                    <Link
                      href={id ? `${historyPaths.listHref}/${encodeURIComponent(id)}` : historyPaths.listHref}
                      className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-[color:var(--s3)]/50"
                    >
                      <span className={cn('size-2 shrink-0 rounded-full', dotTone)} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">
                          {sessionTitle(item.row)}
                        </p>
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{when}</p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {item.score != null ? (
                          <span
                            className={cn(
                              'text-sn-sm font-semibold tabular-nums',
                              scoreTextTone(item.score),
                            )}
                          >
                            {item.score}
                          </span>
                        ) : (
                          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Open</span>
                        )}
                        <ChevronRight
                          className="size-3.5 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--t1)]"
                          aria-hidden
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <RepAnalyticsEmptyState
              message="No sessions yet"
              hint="Complete a practice call to build your history."
            />
          )}
        </div>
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
