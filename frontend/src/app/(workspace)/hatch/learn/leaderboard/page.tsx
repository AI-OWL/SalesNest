'use client';

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  Search,
  Sparkles,
  Zap,
  Loader2,
  Trophy,
  Gauge,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Minus,
  Flame,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnLeaderboardSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { api } from '@/lib/api/authFetch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  HATCH_COMMAND_FLAT_PANEL_CLASS,
  HATCH_COMMAND_SOLID_TILE_CLASS,
  HATCH_LEARN_LIST_PANEL_CLASS,
  HATCH_LEARN_TABLE_CELL_PAD_CLASS,
  HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
  HATCH_LEARN_TABLE_THEAD_STICKY_CLASS,
  hatchLearnTableBodyRowClass,
} from '@/components/hatch/hatchUiTokens';
import { Button } from '@/components/ui/button';

interface HatchLeaderboardEntry {
  user_id: string;
  rank: number;
  name: string;
  avatar: string;
  modules_completed: number;
  quiz_avg_score: number;
  hatch_xp: number;
  blocks_completed: number;
  streak: number;
  change: number;
  total_modules: number;
  days_since_enrollment: number;
}

interface PeerInsightResponse {
  target_name: string;
  target_rank: number | null;
  headline: string;
  their_edge: string[];
  session_story: string;
  your_playbook: string[];
  bridge_the_gap: string[];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function scoreHueClass(pct: number) {
  if (pct >= 75) return 'text-[color:var(--blue)]';
  if (pct >= 55) return 'text-[color:var(--blue-h)]';
  if (pct >= 40) return 'text-[color:var(--t2)]';
  return 'text-[color:var(--t3)]';
}

/** Gold / silver / bronze podium — readable on dark workspace canvas. */
const PODIUM_THEME: Record<
  1 | 2 | 3,
  {
    shell: string;
    rankBadge: string;
    placeLabel: string;
    avatar: string;
    xpClass: string;
    innerWell: string;
    youBadge: string;
  }
> = {
  1: {
    shell:
      'border-amber-400/50 bg-gradient-to-b from-amber-500/[0.18] via-amber-500/[0.06] to-transparent shadow-[0_0_48px_-10px_rgba(245,158,11,0.35)] md:min-h-[320px] md:scale-[1.02] md:z-10',
    rankBadge: 'border-amber-400/45 bg-amber-500/20 text-amber-100',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400/90',
    avatar: 'bg-gradient-to-br from-amber-300 to-amber-600 text-amber-950 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.25)]',
    xpClass: 'text-amber-400',
    innerWell: 'border-amber-500/25 bg-[color:var(--s2)]/90',
    youBadge: 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/35',
  },
  2: {
    shell:
      'border-slate-400/40 bg-gradient-to-b from-slate-300/[0.14] via-slate-400/[0.05] to-transparent shadow-[0_0_36px_-12px_rgba(148,163,184,0.28)] md:min-h-[280px]',
    rankBadge: 'border-slate-400/40 bg-slate-400/15 text-slate-100',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300/90',
    avatar: 'bg-gradient-to-br from-slate-200 to-slate-500 text-slate-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2)]',
    xpClass: 'text-slate-200',
    innerWell: 'border-slate-400/25 bg-[color:var(--s2)]/90',
    youBadge: 'bg-slate-400/20 text-slate-100 ring-1 ring-slate-400/35',
  },
  3: {
    shell:
      'border-orange-700/45 bg-gradient-to-b from-orange-800/[0.22] via-orange-900/[0.08] to-transparent shadow-[0_0_32px_-10px_rgba(234,88,12,0.25)] md:min-h-[260px]',
    rankBadge: 'border-orange-600/40 bg-orange-900/35 text-orange-100',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-orange-400/90',
    avatar: 'bg-gradient-to-br from-orange-600 to-orange-900 text-orange-50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]',
    xpClass: 'text-orange-400',
    innerWell: 'border-orange-700/30 bg-[color:var(--s2)]/90',
    youBadge: 'bg-orange-600/25 text-orange-100 ring-1 ring-orange-500/40',
  },
};

function ChangeIndicator({ change }: { change: number }) {
  if (change > 0) {
    return (
      <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--blue)]">
        <TrendingUp className="h-3 w-3" />
        <span>+{change}</span>
      </div>
    );
  }
  if (change < 0) {
    return (
      <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--t2)]">
        <TrendingDown className="h-3 w-3" />
        <span>{change}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
      <Minus className="h-3 w-3" />
      <span>0</span>
    </div>
  );
}

function PodiumCard({
  entry,
  isMe,
  place,
  onOpen,
}: {
  entry: HatchLeaderboardEntry;
  isMe: boolean;
  place: 1 | 2 | 3;
  onOpen: () => void;
}) {
  const theme = PODIUM_THEME[place];
  const placeWord = place === 1 ? '1st' : place === 2 ? '2nd' : '3rd';

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'relative flex w-full flex-col justify-between rounded-2xl border bg-[color:var(--s1)]/80 p-5 text-left shadow-lg backdrop-blur-[2px] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
        theme.shell,
        isMe && 'ring-2 ring-[color:var(--bb)] ring-offset-2 ring-offset-[color:var(--bg)]',
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          className={cn(
            'inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border px-2 text-xs font-bold tabular-nums',
            theme.rankBadge,
          )}
        >
          #{entry.rank}
        </span>
        <span className={theme.placeLabel}>{placeWord}</span>
        {isMe && (
          <span className={cn('ml-auto rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', theme.youBadge)}>
            You
          </span>
        )}
      </div>
      <div className="mb-5 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-sm font-bold',
              theme.avatar,
            )}
          >
            {initials(entry.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-foreground">{entry.name}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {entry.modules_completed}/{entry.total_modules} scenarios
            </p>
          </div>
        </div>
      </div>
      <div className={cn('space-y-3 rounded-xl border p-3', theme.innerWell)}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Readiness avg</span>
          <span className={cn('font-bold tabular-nums', scoreHueClass(entry.quiz_avg_score))}>
            {Math.round(entry.quiz_avg_score)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Hatch XP</span>
          <span className={cn('font-bold tabular-nums', theme.xpClass)}>{entry.hatch_xp.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Blocks done</span>
          <span className="font-bold tabular-nums text-foreground">{entry.blocks_completed.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between border-t border-[color:var(--line2)] pt-2 text-xs">
          <span className="font-medium text-muted-foreground">Rank Δ</span>
          <ChangeIndicator change={entry.change} />
        </div>
      </div>
    </button>
  );
}

function EmptyPodiumCard({ place }: { place: 2 | 3 }) {
  const theme = PODIUM_THEME[place];
  const placeWord = place === 2 ? '2nd' : '3rd';

  return (
    <div
      className={cn(
        'relative flex w-full flex-col justify-center rounded-2xl border bg-[color:var(--s1)]/80 p-5 text-left shadow-lg backdrop-blur-[2px]',
        theme.shell,
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          className={cn(
            'inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border px-2 text-xs font-bold tabular-nums',
            theme.rankBadge,
          )}
        >
          #{place}
        </span>
        <span className={theme.placeLabel}>{placeWord}</span>
      </div>
      <div className={cn('rounded-xl border border-dashed p-4 text-center', theme.innerWell)}>
        <p className="text-sm font-semibold text-foreground">Position #{place} is open</p>
        <p className="mt-1 text-xs text-muted-foreground">No learner ranked here yet.</p>
      </div>
    </div>
  );
}

export default function HatchLeaderboardPage() {
  const { user } = useAuthStore();
  const [leaderboardData, setLeaderboardData] = useState<HatchLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [peerOpen, setPeerOpen] = useState(false);
  const [peerInsight, setPeerInsight] = useState<PeerInsightResponse | null>(null);
  const [peerLoading, setPeerLoading] = useState(false);
  const [selectedRow, setSelectedRow] = useState<HatchLeaderboardEntry | null>(null);
  const LEADERBOARD_PER_PAGE = 12;

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await api.get<any[]>('/api/hatch/leaderboard');
      if (res.data?.length) {
        setLeaderboardData(
          res.data.map((row, index) => ({
            ...row,
            rank: row.rank || index + 1,
            name: row.name || 'Unknown',
            total_modules: Math.max(1, row.total_modules ?? 1),
            days_since_enrollment: Math.max(1, row.days_since_enrollment ?? 1),
          })),
        );
      } else {
        setLeaderboardData([]);
      }
      setLoading(false);
    })();
  }, []);

  const myEntry = useMemo(() => leaderboardData.find((e) => e.user_id === user?.id), [leaderboardData, user]);
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? leaderboardData.filter((r) => r.name.toLowerCase().includes(q)) : leaderboardData;
  }, [leaderboardData, searchQuery]);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / LEADERBOARD_PER_PAGE));
  const paginatedRows = useMemo(() => {
    const start = (leaderboardPage - 1) * LEADERBOARD_PER_PAGE;
    return filteredRows.slice(start, start + LEADERBOARD_PER_PAGE);
  }, [filteredRows, leaderboardPage]);

  const top3 = useMemo(() => [...leaderboardData].sort((a, b) => a.rank - b.rank).slice(0, 3), [leaderboardData]);
  const podiumSteps = useMemo(() => {
    const sorted = [...top3].sort((a, b) => a.rank - b.rank);
    const first = sorted.find((row) => row.rank === 1) ?? null;
    const second = sorted.find((row) => row.rank === 2) ?? null;
    const third = sorted.find((row) => row.rank === 3) ?? null;

    return [
      { entry: second, place: 2 as const },
      { entry: first, place: 1 as const },
      { entry: third, place: 3 as const },
    ];
  }, [top3]);

  useEffect(() => {
    setLeaderboardPage(1);
  }, [searchQuery]);

  useEffect(() => {
    if (leaderboardPage > totalPages) setLeaderboardPage(totalPages);
  }, [leaderboardPage, totalPages]);

  const openPeerProfile = useCallback((row: HatchLeaderboardEntry) => {
    setSelectedRow(row);
    setPeerInsight(null);
    setPeerOpen(true);
    (async () => {
      setPeerLoading(true);
      const res = await api.post<PeerInsightResponse>('/api/hatch/leaderboard/insights/peer', { target_user_id: row.user_id });
      if (res.data) setPeerInsight(res.data);
      setPeerLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnLeaderboardSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="pb-24">
      <div className="sn-dashboard-readable mx-auto w-full max-w-6xl space-y-8 px-7 sm:px-8">
        <header className="border-b border-[color:var(--line2)] pb-7">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">Leaderboard</p>
            <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Your rank & field
            </h1>
            <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
              Same leaderboard surface as owner view, powered by sales rep cohort data.
            </p>
          </div>
        </header>

        <div className={cn(HATCH_COMMAND_FLAT_PANEL_CLASS, 'p-5 sm:p-6')}>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--blue)] p-0 text-base font-bold text-white')}>
                {initials((myEntry?.name ?? 'You') || 'You')}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Your snapshot</p>
                <p className="mt-0.5 text-lg font-semibold tracking-tight text-foreground">{myEntry?.name?.split(' ')[0] ?? 'You'} · cohort practice</p>
              </div>
            </div>
            <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {leaderboardData.length} learners
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
            {[
              { label: 'Rank', value: myEntry ? `#${myEntry.rank}` : '—', sub: 'Cohort', icon: Trophy },
              { label: 'Hatch XP', value: (myEntry?.hatch_xp ?? 0).toLocaleString(), sub: 'Proficiency', icon: Zap },
              { label: 'Readiness', value: myEntry ? `${Math.round(myEntry.quiz_avg_score)}%` : '—', sub: 'Quiz avg', icon: Gauge },
              { label: 'Scenarios', value: myEntry ? `${myEntry.modules_completed}/${myEntry.total_modules}` : '0/0', sub: 'Progress', icon: BookOpen },
            ].map((cell) => (
              <div key={cell.label} className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{cell.label}</span>
                  <cell.icon className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">{cell.value}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{cell.sub}</p>
              </div>
            ))}
          </div>
          {myEntry && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[color:var(--line2)] pt-4 text-xs text-muted-foreground">
              <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1 font-medium">
                Blocks <strong className="text-foreground">{myEntry.blocks_completed.toLocaleString()}</strong>
              </span>
              <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1 font-medium">
                <Flame className="mr-1 inline h-3.5 w-3.5 text-[color:var(--blue)]" /> Streak{' '}
                <strong className="text-foreground">{myEntry.streak}d</strong>
              </span>
            </div>
          )}
        </div>

        {top3.length > 0 && (
          <div className="mb-8">
           
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
              {podiumSteps.map(({ entry, place }) =>
                entry ? (
                  <PodiumCard key={`${place}-${entry.user_id}`} entry={entry} place={place} isMe={entry.user_id === user?.id} onOpen={() => openPeerProfile(entry)} />
                ) : place === 1 ? (
                  <div key={`empty-${place}`} />
                ) : (
                  <EmptyPodiumCard key={`empty-${place}`} place={place} />
                ),
              )}
            </div>
          </div>
        )}

        <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, 'space-y-0 p-0')}>
          <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-5 py-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="inline-flex w-fit max-w-full flex-wrap gap-0.5 rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5">
                {['Week', 'Month', 'Year'].map((k) => (
                  <Button key={k} type="button" variant="ghost" size="sm" className={cn(k === 'Week' && 'bg-[color:var(--s1)] text-[color:var(--blue)]')}>
                    {k}
                  </Button>
                ))}
              </div>
              <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" />
                <input
                  type="text"
                  placeholder="Search learners…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 pr-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t2)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-1 focus-visible:ring-[color:var(--bb)]/30"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div className="min-h-[520px] max-h-[520px] overflow-y-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px] text-[color:var(--t1)]">
                <thead className={HATCH_LEARN_TABLE_THEAD_STICKY_CLASS}>
                <tr>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left align-middle')}>Rank</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left align-middle')}>Learner</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Scenarios</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Readiness</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>XP</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Streak</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Δ</th>
                </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row, idx) => {
                    const isMe = row.user_id === user?.id;
                    const rowIndex = (leaderboardPage - 1) * LEADERBOARD_PER_PAGE + idx;
                    return (
                      <tr
                        key={row.user_id || `${row.rank}-${idx}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => openPeerProfile(row)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openPeerProfile(row);
                          }
                        }}
                        className={cn(
                          'cursor-pointer min-h-[56px]',
                          hatchLearnTableBodyRowClass(rowIndex, { emphasis: isMe }),
                        )}
                      >
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'align-middle')}>
                          <span className="inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 text-xs font-bold tabular-nums text-[color:var(--t1)]">
                            #{row.rank}
                          </span>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'align-middle')}>
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-xs font-bold text-white">
                              {initials(row.name)}
                            </div>
                            <span className={cn('truncate font-medium', isMe ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]')}>
                              {row.name}
                              {isMe && <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]/80">You</span>}
                            </span>
                          </div>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums text-[color:var(--t2)]')}>{row.modules_completed}</td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums')}>
                          <span className={cn('font-medium', scoreHueClass(row.quiz_avg_score))}>{Math.round(row.quiz_avg_score)}%</span>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right')}>
                          <span className="font-semibold tabular-nums text-[color:var(--t1)]">{row.hatch_xp.toLocaleString()}</span>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right')}>
                          <span className="tabular-nums text-[color:var(--t2)]">{row.streak}d</span>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right align-middle')}>
                          <div onClick={(e: MouseEvent) => e.stopPropagation()}>
                            <ChangeIndicator change={row.change} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-[13px] text-[color:var(--t2)]">
                        {searchQuery ? `No results for "${searchQuery}"` : 'No cohort data yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              currentPage={leaderboardPage}
              totalPages={totalPages}
              totalItems={filteredRows.length}
              itemsPerPage={LEADERBOARD_PER_PAGE}
              onPageChange={setLeaderboardPage}
              className="!rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-3 sm:flex-row [&_p]:text-[12px] [&_p]:text-[color:var(--t2)]"
            />
          </div>
        </div>
      </div>

      <Dialog open={peerOpen} onOpenChange={setPeerOpen}>
        <DialogContent className="max-h-[min(92vh,920px)] max-w-3xl overflow-y-auto border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 text-foreground shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
          <DialogHeader className="border-b border-[color:var(--line2)] px-6 py-4 text-left">
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
              <Sparkles className="h-5 w-5 text-[color:var(--blue)]" />
              {selectedRow?.name ?? peerInsight?.target_name ?? 'Learner profile'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 px-6 py-5">
            {peerLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
                <Loader2 className="h-10 w-10 animate-spin text-[color:var(--blue)]" />
                <p className="text-sm">Building profile…</p>
              </div>
            ) : peerInsight ? (
              <>
                {peerInsight.headline ? <p className="text-base font-semibold leading-snug text-foreground">{peerInsight.headline}</p> : null}
                <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Their edge</h4>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                    {peerInsight.their_edge.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
                <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Your playbook</h4>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                    {peerInsight.your_playbook.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
                <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bridge</h4>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-[13px] text-foreground/90">
                    {peerInsight.bridge_the_gap.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load AI notes.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </HatchLearnDashboardShell>
  );
}