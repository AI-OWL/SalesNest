'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { FileText, Search, Trophy, Zap } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/ui/PageHeader';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  fetchTeamCalls,
  teamCallsQueryKey,
  type TeamCallHighlight,
  type TeamCallsDateRange,
  type TeamCallsQuery,
  type TeamCallsScoreFilter,
  type TeamCallsSort,
  type TeamCallType,
} from './api';
import { ScoreRing } from './ScoreRing';
import {
  formatDuration,
  formatOccurredAt,
  scoreBandBadgeClass,
  scoreBandDotClass,
  scoreBandLabel,
} from './scoreBand';

const PAGE_SIZE = 10;

const SCORE_FILTERS: { value: TeamCallsScoreFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'strong', label: 'Strong' },
  { value: 'on_track', label: 'On track' },
  { value: 'needs_work', label: 'Needs work' },
  { value: 'unscored', label: 'Unscored' },
];

const DATE_FILTERS: { value: TeamCallsDateRange; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '30d', label: '30 days' },
  { value: '7d', label: '7 days' },
];

const AVATAR_TINTS = [
  'bg-violet-500/15 text-violet-600 dark:text-violet-300',
  'bg-blue-500/15 text-blue-600 dark:text-blue-300',
  'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
  'bg-amber-500/15 text-amber-600 dark:text-amber-300',
  'bg-rose-500/15 text-rose-600 dark:text-rose-300',
];

function avatarInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function avatarTint(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

export function TeamCallsClient() {
  const [callType, setCallType] = useState<TeamCallType>('practice');
  const [search, setSearch] = useState('');
  const [repId, setRepId] = useState('all');
  const [scoreBand, setScoreBand] = useState<TeamCallsScoreFilter>('all');
  const [dateRange, setDateRange] = useState<TeamCallsDateRange>('all');
  const [sort, setSort] = useState<TeamCallsSort>('newest');
  const [page, setPage] = useState(1);

  const query: TeamCallsQuery = {
    search: search.trim() || undefined,
    repId,
    scoreBand,
    callType,
    dateRange,
    sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: teamCallsQueryKey(query),
    queryFn: () => fetchTeamCalls(query),
    staleTime: 30_000,
  });

  const summary = data?.summary;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const reps = data?.reps ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const distributionTotal =
    (summary?.distribution.strong ?? 0) +
    (summary?.distribution.on_track ?? 0) +
    (summary?.distribution.needs_work ?? 0) +
    (summary?.distribution.unscored ?? 0);

  function withReset<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        overline="Team"
        title="Team calls"
        description="Every practice and uploaded call your team has run, with scores and coaching in one place."
      />

      <div className="flex-1 space-y-6 px-5 py-6 sm:px-8">
        <Tabs value={callType} onValueChange={(v) => withReset(setCallType)(v as TeamCallType)}>
          <TabsList>
            <TabsTrigger value="practice">Practice calls</TabsTrigger>
            <TabsTrigger value="uploaded">Uploaded calls</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 lg:col-span-2">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Average score
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[2.25rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[color:var(--t1)]">
                {summary?.average_score != null ? Math.round(summary.average_score) : '--'}
              </span>
              <span className="text-sn-sm text-[color:var(--t3)]">
                across {summary?.total_calls ?? 0} {callType === 'practice' ? 'practice calls' : 'uploaded calls'}
              </span>
            </div>

            <div className="mt-4 h-56 w-full">
              {isLoading ? (
                <div className="h-full w-full animate-pulse rounded-xl bg-[color:var(--s3)]" />
              ) : summary && summary.trend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={summary.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="teamCallsScoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: string) =>
                        new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                      }
                      minTickGap={24}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ stroke: 'var(--line)' }}
                      content={({ active, payload }) => {
                        const p = active ? payload?.[0]?.payload : undefined;
                        if (!p) return null;
                        return (
                          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
                            <p className="text-sn-xs text-[color:var(--t2)]">
                              {new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </p>
                            <p className="text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
                              {p.average_score}/100
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="average_score"
                      stroke="var(--blue)"
                      strokeWidth={2.5}
                      fill="url(#teamCallsScoreFill)"
                      dot={{ r: 3, fill: 'var(--blue)', strokeWidth: 0 }}
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="text-sn-sm font-medium text-[color:var(--t1)]">No scored calls yet</p>
                  <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                    Scores will chart here once your team completes calls.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Highlights</p>
            <div className="mt-3 space-y-2">
              <HighlightRow icon={Trophy} label="Best run" highlight={summary?.best ?? null} callType={callType} />
              <HighlightRow icon={Zap} label="Latest" highlight={summary?.latest ?? null} callType={callType} />
            </div>

            <div className="mt-4">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[color:var(--s3)]">
                {distributionTotal > 0 ? (
                  <>
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${((summary?.distribution.strong ?? 0) / distributionTotal) * 100}%` }}
                    />
                    <div
                      className="bg-[color:var(--blue)]"
                      style={{ width: `${((summary?.distribution.on_track ?? 0) / distributionTotal) * 100}%` }}
                    />
                    <div
                      className="bg-rose-500"
                      style={{ width: `${((summary?.distribution.needs_work ?? 0) / distributionTotal) * 100}%` }}
                    />
                  </>
                ) : null}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'Strong', value: summary?.distribution.strong ?? 0 },
                  { label: 'On track', value: summary?.distribution.on_track ?? 0 },
                  { label: 'Needs work', value: summary?.distribution.needs_work ?? 0 },
                  { label: 'Unscored', value: summary?.distribution.unscored ?? 0 },
                ].map((d) => (
                  <div key={d.label}>
                    <p className="text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">{d.value}</p>
                    <p className="text-[11px] text-[color:var(--t3)]">{d.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
            <Input
              value={search}
              onChange={(e) => withReset(setSearch)(e.target.value)}
              placeholder="Search calls or reps"
              className="h-8 pl-8"
            />
          </div>

          <Select value={repId} onValueChange={withReset(setRepId)}>
            <SelectTrigger size="sm" className="min-w-[9rem]">
              <SelectValue placeholder="Everyone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              {reps.map((rep) => (
                <SelectItem key={rep.id} value={rep.id}>
                  {rep.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5">
            {SCORE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => withReset(setScoreBand)(f.value)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-sn-xs font-medium transition-colors',
                  scoreBand === f.value
                    ? 'bg-[color:var(--blue)] text-white'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5">
            {DATE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => withReset(setDateRange)(f.value)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-sn-xs font-medium transition-colors',
                  dateRange === f.value
                    ? 'bg-[color:var(--blue)] text-white'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <Select value={sort} onValueChange={(v) => withReset(setSort)(v as TeamCallsSort)}>
            <SelectTrigger size="sm" className="sm:ml-auto min-w-[9rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="score_desc">Highest score</SelectItem>
              <SelectItem value="score_asc">Lowest score</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]">
          <div className="flex items-center justify-between border-b border-[color:var(--line)] px-4 py-2.5">
            <span className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Calls</span>
            <span className="text-sn-xs text-[color:var(--t3)]">
              {total > 0 ? `${(page - 1) * PAGE_SIZE + 1}-${Math.min(page * PAGE_SIZE, total)} of ${total}` : '0 of 0'}
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-[color:var(--s3)]" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-8 text-center text-sn-sm text-[color:var(--t2)]">
              {error instanceof Error ? error.message : 'Failed to load team calls.'}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">No calls found</p>
              <p className="mt-1 text-sn-xs text-[color:var(--t3)]">Try widening the filters or date range.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[color:var(--line)]">
              {items.map((call) => (
                <li key={call.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                  <ScoreRing score={call.score} band={call.score_band} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{call.title}</p>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                          scoreBandBadgeClass(call.score_band),
                        )}
                      >
                        <span className={cn('size-1.5 rounded-full', scoreBandDotClass(call.score_band))} />
                        {scoreBandLabel(call.score_band)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sn-xs text-[color:var(--t3)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn(
                            'flex size-4 items-center justify-center rounded-full text-[9px] font-bold',
                            avatarTint(call.rep.id),
                          )}
                        >
                          {avatarInitials(call.rep.name)}
                        </span>
                        {call.rep.name}
                      </span>
                      <span>{formatDuration(call.duration_seconds)}</span>
                      <span>{formatOccurredAt(call.occurred_at)}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={call.transcript_href}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 text-sn-xs font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]"
                    >
                      <FileText className="size-3.5 text-[color:var(--t2)]" />
                      Transcript
                    </Link>
                    <Link
                      href={call.analysis_href}
                      className="inline-flex h-8 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-medium text-white transition-colors hover:bg-[color:var(--blue-h)]"
                    >
                      Analysis
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-[color:var(--line)] px-4 py-2.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[color:var(--line2)] px-2.5 py-1 text-sn-xs font-medium text-[color:var(--t2)] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sn-xs text-[color:var(--t3)]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[color:var(--line2)] px-2.5 py-1 text-sn-xs font-medium text-[color:var(--t2)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function HighlightRow({
  icon: Icon,
  label,
  highlight,
  callType,
}: {
  icon: typeof Trophy;
  label: string;
  highlight: TeamCallHighlight | null;
  callType: TeamCallType;
}) {
  if (!highlight) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[color:var(--line)] px-3 py-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)]">
          <Icon className="size-4 text-[color:var(--t3)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-[color:var(--t3)]">{label}</p>
          <p className="truncate text-sn-xs text-[color:var(--t3)]">No {callType} calls yet</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[color:var(--line)] px-3 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)]">
        <Icon className="size-4 text-[color:var(--t2)]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-[color:var(--t3)]">{label}</p>
        <p className="truncate text-sn-xs font-medium text-[color:var(--t1)]">{highlight.title}</p>
        <p className="truncate text-[11px] text-[color:var(--t3)]">{highlight.rep_name}</p>
      </div>
      <span className="shrink-0 text-sn-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
        {highlight.score}
      </span>
    </div>
  );
}
