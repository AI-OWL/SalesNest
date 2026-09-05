'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Minus, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { A_FOCUS, EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminIndexCell,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import {
  scoreFill,
  type VoiceRepPerformance,
  type VoiceTrajectory,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'needs_help' | 'declining' | 'stale' | 'strong';

type Props = {
  rows: VoiceRepPerformance[];
  focusUserIds?: string[] | null;
  focusLabel?: string | null;
  onRepClick?: (userId: string) => void;
  onClearFocus?: () => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function statusDot(status: VoiceRepPerformance['status']): string {
  if (status === 'needs_coaching') return 'var(--r)';
  if (status === 'weak_skill') return 'var(--a)';
  if (status === 'strong') return 'var(--g)';
  if (status === 'solid') return 'var(--a)';
  return 'var(--t3)';
}

function ScoreText({ value }: { value: number | null }) {
  if (value == null) {
    return <span className="tabular-nums text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
  }
  const rounded = Math.round(value);
  return (
    <span
      className="text-[13px] font-semibold tabular-nums tracking-[-0.02em]"
      style={{ color: scoreFill(rounded) }}
    >
      {rounded}
    </span>
  );
}

function TrajectoryCell({
  trajectory,
  delta,
}: {
  trajectory: VoiceTrajectory;
  delta: number | null;
}) {
  if (trajectory === 'improving') {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-[12px] font-medium tabular-nums text-[color:var(--g)]">
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
        {delta != null ? `+${delta}` : 'Up'}
      </span>
    );
  }
  if (trajectory === 'declining') {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-[12px] font-medium tabular-nums text-[color:var(--r)]">
        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
        {delta != null ? String(delta) : 'Down'}
      </span>
    );
  }
  if (trajectory === 'flat') {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-[12px] text-[color:var(--t2)]">
        <Minus className="size-3.5 shrink-0" aria-hidden />
        Flat
      </span>
    );
  }
  return <span className="text-[12px] text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
}

function MetricStack({
  primary,
  secondary,
  warn = false,
}: {
  primary: string;
  secondary?: string | null;
  warn?: boolean;
}) {
  return (
    <div className="text-right">
      <p
        className={cn(
          'tabular-nums text-[13px] font-medium',
          warn ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
        )}
      >
        {primary}
      </p>
      {secondary ? (
        <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">{secondary}</p>
      ) : null}
    </div>
  );
}

export function VoicePerformanceBoard({
  rows,
  focusUserIds,
  focusLabel,
  onRepClick,
  onClearFocus,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const focusSet = useMemo(
    () => (focusUserIds && focusUserIds.length > 0 ? new Set(focusUserIds) : null),
    [focusUserIds],
  );

  const counts = useMemo(() => {
    const needsHelp = rows.filter(
      (r) => r.status === 'needs_coaching' || r.status === 'weak_skill' || r.trajectory === 'declining',
    ).length;
    const declining = rows.filter((r) => r.trajectory === 'declining').length;
    const stale = rows.filter((r) => (r.idleDays ?? 0) >= 5).length;
    const strong = rows.filter((r) => r.status === 'strong').length;
    return { needsHelp, declining, stale, strong };
  }, [rows]);

  const filtered = useMemo(() => {
    let list = rows;
    if (focusSet) list = list.filter((r) => focusSet.has(r.userId));
    if (filter === 'needs_help') {
      list = list.filter(
        (r) => r.status === 'needs_coaching' || r.status === 'weak_skill' || r.trajectory === 'declining',
      );
    } else if (filter === 'declining') {
      list = list.filter((r) => r.trajectory === 'declining');
    } else if (filter === 'stale') {
      list = list.filter((r) => (r.idleDays ?? 0) >= 5);
    } else if (filter === 'strong') {
      list = list.filter((r) => r.status === 'strong');
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          (r.weakestSkill?.toLowerCase().includes(q) ?? false),
      );
    }
    return list;
  }, [rows, focusSet, filter, query]);

  const bottom = useMemo(
    () =>
      [...rows]
        .filter((r) => r.avgScore != null)
        .sort((a, b) => (a.avgScore as number) - (b.avgScore as number))
        .slice(0, 5),
    [rows],
  );
  const top = useMemo(
    () =>
      [...rows]
        .filter((r) => r.avgScore != null)
        .sort((a, b) => (b.avgScore as number) - (a.avgScore as number))
        .slice(0, 5),
    [rows],
  );

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: rows.length },
    { id: 'needs_help', label: 'Needs help', count: counts.needsHelp },
    { id: 'declining', label: 'Declining', count: counts.declining },
    { id: 'stale', label: 'Idle', count: counts.stale },
    { id: 'strong', label: 'Strong', count: counts.strong },
  ];

  if (rows.length === 0) {
    return (
      <AdminBlock title="Rep performance" subtitle="Scores, consistency, and trajectory in Training Hub.">
        <EmptyPanel
          title="No practice yet"
          hint="When reps run Training Hub sessions, this board fills with scores and trends."
          minHeight={0}
        />
      </AdminBlock>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <AdminBlock title="Bottom performers" subtitle="Lowest avg scores — coach these first.">
          <ul className="divide-y divide-[color:color-mix(in_oklab,var(--t3)_22%,var(--s3))] overflow-hidden rounded-[14px] border border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))] bg-[color:var(--s3)]">
            {bottom.map((r, i) => (
              <li key={r.userId}>
                <button
                  type="button"
                  onClick={() => onRepClick?.(r.userId)}
                  className={cn(
                    'flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[color:var(--s2)]/45',
                    A_FOCUS,
                  )}
                >
                  <AdminIndexCell value={i + 1} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{r.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">
                      {r.weakestSkill ? r.weakestSkill : `${r.sessionCount} sessions`}
                    </p>
                  </div>
                  <ScoreText value={r.avgScore} />
                  <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </AdminBlock>

        <AdminBlock title="Top performers" subtitle="Peer models for drills and pairing.">
          <ul className="divide-y divide-[color:color-mix(in_oklab,var(--t3)_22%,var(--s3))] overflow-hidden rounded-[14px] border border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))] bg-[color:var(--s3)]">
            {top.map((r, i) => (
              <li key={r.userId}>
                <button
                  type="button"
                  onClick={() => onRepClick?.(r.userId)}
                  className={cn(
                    'flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[color:var(--s2)]/45',
                    A_FOCUS,
                  )}
                >
                  <AdminIndexCell value={i + 1} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{r.name}</p>
                    <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
                      <TrajectoryCell trajectory={r.trajectory} delta={r.scoreDelta} />
                    </p>
                  </div>
                  <ScoreText value={r.avgScore} />
                  <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </AdminBlock>
      </div>

      <AdminBlock
        title="Rep roster"
        subtitle={
          focusLabel
            ? `Focused on: ${focusLabel}`
            : 'Trend, activity, and mix — ordered for coaching scan.'
        }
        action={
          focusSet ? (
            <button
              type="button"
              onClick={onClearFocus}
              className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              Clear focus
            </button>
          ) : null
        }
      >
        <AdminDetailTable
          density="compact"
          scrollable
          primaryColumn={1}
          toolbar={
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      'rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors',
                      filter === f.id
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                      A_FOCUS,
                    )}
                  >
                    {f.label}
                    <span className="ml-1.5 tabular-nums text-[color:var(--t3)]">{f.count}</span>
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:max-w-[240px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reps or skills"
                  className="h-9 rounded-[10px] border-[color:color-mix(in_oklab,var(--t3)_38%,var(--s3))] bg-[color:var(--s1)] pl-9 text-[13px] shadow-none"
                  aria-label="Search rep roster"
                />
              </div>
            </div>
          }
          footerLabel={`${filtered.length} of ${rows.length} reps · click row for detail`}
          empty="No reps match this filter."
          columns={[
            { label: '#', className: 'w-10' },
            'Rep',
            { label: 'Avg', align: 'right' },
            { label: 'Trend', align: 'right' },
            { label: 'Activity', align: 'right' },
            { label: 'Complete', align: 'right' },
            { label: 'Abandon', align: 'right' },
            { label: 'Voice', align: 'right' },
            'Focus skill',
          ]}
          rows={filtered.map((r, index) => ({
            key: r.userId,
            onClick: onRepClick ? () => onRepClick(r.userId) : undefined,
            cells: [
              <div key="rank" className="flex items-center gap-2">
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: statusDot(r.status) }}
                  title={r.statusLabel}
                  aria-label={r.statusLabel}
                />
                <AdminIndexCell value={index + 1} />
              </div>,
              <div key="rep" className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[10px] font-semibold tracking-wide text-[color:var(--t2)]">
                  {initials(r.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                    {r.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">
                    {r.statusLabel}
                    {r.sessionCount > 0 ? ` · ${r.sessionCount} sessions` : ''}
                  </p>
                </div>
              </div>,
              <ScoreText key="avg" value={r.avgScore} />,
              <TrajectoryCell key="t" trajectory={r.trajectory} delta={r.scoreDelta} />,
              <MetricStack
                key="act"
                primary={
                  r.idleDays == null
                    ? `${r.activeDays}d active`
                    : r.idleDays >= 5
                      ? `${r.idleDays}d idle`
                      : `${r.activeDays}d active`
                }
                secondary={
                  r.consistencyPct != null ? `${r.consistencyPct}% consistency` : null
                }
                warn={(r.idleDays ?? 0) >= 5}
              />,
              <MetricStack
                key="c"
                primary={r.completionPct == null ? ADMIN_EMPTY : `${r.completionPct}%`}
                warn={(r.completionPct ?? 100) < 60}
              />,
              <MetricStack
                key="a"
                primary={r.abandonPct == null ? ADMIN_EMPTY : `${r.abandonPct}%`}
                warn={(r.abandonPct ?? 0) >= 30}
              />,
              <MetricStack
                key="v"
                primary={r.voiceSharePct == null ? ADMIN_EMPTY : `${r.voiceSharePct}%`}
                warn={(r.voiceSharePct ?? 100) < 40}
              />,
              <div key="f" className="min-w-0 max-w-[11rem]">
                <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                  {r.weakestSkill ?? ADMIN_EMPTY}
                </p>
                {r.weakestScore != null ? (
                  <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
                    Skill score {Math.round(r.weakestScore)}
                  </p>
                ) : null}
              </div>,
            ],
          }))}
        />
        <p className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[color:var(--t3)]">
          <span className="inline-flex items-center gap-1">
            <ArrowUp className="size-3" aria-hidden /> improving ≥+4
          </span>
          <span className="inline-flex items-center gap-1">
            <ArrowDown className="size-3" aria-hidden /> declining ≤−4
          </span>
        </p>
      </AdminBlock>
    </div>
  );
}
