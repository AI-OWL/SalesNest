'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Minus, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { A_FOCUS, AnalyticsInlineEmpty, EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  ADMIN_TABLE_MEMBER_COLUMN,
  AdminIndexCell,
  AnalyticsMemberName,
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
      className="text-sn-sm font-semibold tabular-nums tracking-[-0.02em]"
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
      <span className="inline-flex items-center justify-end gap-1 text-sn-xs font-medium tabular-nums text-[color:var(--g)]">
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
        {delta != null ? `+${delta}` : 'Up'}
      </span>
    );
  }
  if (trajectory === 'declining') {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-sn-xs font-medium tabular-nums text-[color:var(--r)]">
        <TrendingDown className="size-3.5 shrink-0" aria-hidden />
        {delta != null ? String(delta) : 'Down'}
      </span>
    );
  }
  if (trajectory === 'flat') {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-sn-xs text-[color:var(--t2)]">
        <Minus className="size-3.5 shrink-0" aria-hidden />
        Flat
      </span>
    );
  }
  return <span className="text-sn-xs text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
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
          'tabular-nums text-sn-sm font-medium',
          warn ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
        )}
      >
        {primary}
      </p>
      {secondary ? (
        <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">{secondary}</p>
      ) : null}
    </div>
  );
}

const STANDOUT_COLUMN_MIN_H = 'min-h-[12.5rem]';

const STANDOUT_LIST_SHELL = cn(
  'flex flex-1 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)]',
  'bg-[color:var(--s2)]/30',
  STANDOUT_COLUMN_MIN_H,
);

function StandoutEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <li className="flex flex-1 flex-col items-center justify-center px-5 py-8">
      <AnalyticsInlineEmpty title={title} hint={hint} />
    </li>
  );
}

function StandoutColumn({
  label,
  emptyTitle,
  emptyHint,
  children,
}: {
  label: string;
  emptyTitle: string;
  emptyHint: string;
  children: ReactNode;
}) {
  const empty = !children;
  return (
    <div className={cn('flex min-h-0 flex-col', STANDOUT_COLUMN_MIN_H)}>
      <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.05em] text-[color:var(--t3)]">
        {label}
      </p>
      <ul className={cn(STANDOUT_LIST_SHELL, empty ? 'divide-y-0' : 'divide-y divide-[color:var(--line)]')}>
        {empty ? <StandoutEmpty title={emptyTitle} hint={emptyHint} /> : children}
      </ul>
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
      <AdminBlock
        title="Rep performance"
        subtitle="No sessions in range"
      >
        <EmptyPanel title="No practice yet" hint="Shows up after reps train." minHeight={0} />
      </AdminBlock>
    );
  }

  return (
    <div className="space-y-4">
      <AdminBlock title="Standouts">
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
          <StandoutColumn
            label="Coach first"
            emptyTitle="No one to coach yet"
            emptyHint="Scores appear after practice."
          >
            {bottom.length === 0
              ? null
              : bottom.map((r, i) => (
                  <li key={r.userId}>
                    <button
                      type="button"
                      onClick={() => onRepClick?.(r.userId)}
                      className={cn(
                        'flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[color:var(--s2)]/55',
                        A_FOCUS,
                      )}
                    >
                      <AdminIndexCell value={i + 1} />
                      <AnalyticsMemberName
                        className="flex-1"
                        name={r.name}
                        meta={r.weakestSkill ?? `${r.sessionCount} sessions`}
                      />
                      <ScoreText value={r.avgScore} />
                      <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    </button>
                  </li>
                ))}
          </StandoutColumn>
          <StandoutColumn
            label="Peer models"
            emptyTitle="No top performers yet"
            emptyHint="Scores appear after practice."
          >
            {top.length === 0
              ? null
              : top.map((r, i) => (
                  <li key={r.userId}>
                    <button
                      type="button"
                      onClick={() => onRepClick?.(r.userId)}
                      className={cn(
                        'flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[color:var(--s2)]/55',
                        A_FOCUS,
                      )}
                    >
                      <AdminIndexCell value={i + 1} />
                      <div className="min-w-0 flex-1">
                        <p
                          className="text-sn-sm font-semibold leading-snug text-[color:var(--t1)] [overflow-wrap:anywhere]"
                          title={r.name}
                        >
                          {r.name}
                        </p>
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
                          <TrajectoryCell trajectory={r.trajectory} delta={r.scoreDelta} />
                        </p>
                      </div>
                      <ScoreText value={r.avgScore} />
                      <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    </button>
                  </li>
                ))}
          </StandoutColumn>
        </div>
      </AdminBlock>

      <AdminBlock
        title="Rep roster"
        subtitle={focusLabel ? focusLabel : `${rows.length} reps`}
        action={
          focusSet ? (
            <button
              type="button"
              onClick={onClearFocus}
              className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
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
          bareToolbar
          disableDataToolbar
          builtinSearch={false}
          toolbar={
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      'rounded-[8px] px-2.5 py-1.5 text-sn-xs font-medium transition-colors',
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
                  className="h-9 rounded-[10px] border-[color:var(--line2)] bg-transparent pl-9 text-sn-sm shadow-none"
                  aria-label="Search rep roster"
                />
              </div>
            </div>
          }
          footerLabel={`${filtered.length} of ${rows.length} reps`}
          empty="No matches"
          columns={[
            { label: '#', className: 'w-10' },
            { label: 'Rep', className: ADMIN_TABLE_MEMBER_COLUMN },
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
              <div key="rep" className="flex min-w-0 items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-sn-xs font-semibold tracking-wide text-[color:var(--t2)]">
                  {initials(r.name)}
                </span>
                <AnalyticsMemberName
                  name={r.name}
                  meta={
                    r.sessionCount > 0
                      ? `${r.statusLabel} · ${r.sessionCount} sessions`
                      : r.statusLabel
                  }
                />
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
                <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">
                  {r.weakestSkill ?? ADMIN_EMPTY}
                </p>
                {r.weakestScore != null ? (
                  <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">
                    Skill score {Math.round(r.weakestScore)}
                  </p>
                ) : null}
              </div>,
            ],
          }))}
        />
      </AdminBlock>
    </div>
  );
}
