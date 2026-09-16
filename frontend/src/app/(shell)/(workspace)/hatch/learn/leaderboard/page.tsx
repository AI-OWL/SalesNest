'use client';

import Link from 'next/link';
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
  ChevronRight,
  GraduationCap,
  BarChart3,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { gamificationApi } from '@/features/gamification/api';
import { HatchLearnLeaderboardSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { api } from '@/lib/api/authFetch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import {
  HATCH_COMMAND_SOLID_TILE_CLASS,
  HATCH_LEARN_LIST_PANEL_CLASS,
  HATCH_LEARN_TABLE_CELL_PAD_CLASS,
  HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
  HATCH_LEARN_TABLE_THEAD_STICKY_CLASS,
  REP_KPI_ICON_SHELL,
  hatchLearnTableBodyRowClass,
} from '@/components/hatch/hatchUiTokens';
import { PODIUM_CARD_BASE, PODIUM_THEME } from '@/features/leaderboard/podiumTheme';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';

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

/** Same KPI shell as Performance Report / Learning Analytics program view. */
const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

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
  return <span className="text-xs font-semibold tabular-nums text-[color:var(--t2)]">0</span>;
}

type SnapshotKpiItem = {
  name: string;
  value: string;
  hint: string;
  hintClass: string;
  isEmpty: boolean;
  Icon: typeof Trophy;
  iconShell: string;
};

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
      className={cn(PODIUM_CARD_BASE, theme.shell, isMe && theme.youRing)}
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
      <div className={cn('space-y-3 rounded-lg p-3', theme.innerWell)}>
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
        <div className="flex items-center justify-between pt-2 text-xs">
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
      className={cn(PODIUM_CARD_BASE, 'justify-center', theme.shell)}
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

function mapGamificationToHatch(
  rows: Array<{
    user_id: string;
    name?: string;
    rank?: number;
    total_sessions?: number;
    average_score?: number;
    xp_total?: number;
    streak_current?: number;
  }>,
): HatchLeaderboardEntry[] {
  return rows.map((row, index) => {
    const sessions = row.total_sessions ?? 0;
    return {
      user_id: row.user_id,
      rank: row.rank || index + 1,
      name: row.name || 'Unknown',
      avatar: '',
      modules_completed: sessions,
      quiz_avg_score: row.average_score || 0,
      hatch_xp: row.xp_total || 0,
      blocks_completed: sessions,
      streak: row.streak_current || 0,
      change: 0,
      total_modules: Math.max(1, sessions),
      days_since_enrollment: 1,
    };
  });
}

export default function HatchLeaderboardPage() {
  const { user } = useAuthStore();
  const { summary } = useGamificationStore();
  const [leaderboardData, setLeaderboardData] = useState<HatchLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [peerOpen, setPeerOpen] = useState(false);
  const [peerInsight, setPeerInsight] = useState<PeerInsightResponse | null>(null);
  const [peerLoading, setPeerLoading] = useState(false);
  const [selectedRow, setSelectedRow] = useState<HatchLeaderboardEntry | null>(null);
  const LEADERBOARD_PER_PAGE = 12;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await api.get<any[]>('/api/hatch/leaderboard');
        if (cancelled) return;
        const hatchRows = Array.isArray(res.data) ? res.data : [];
        if (!res.error && hatchRows.length) {
          setLeaderboardData(
            hatchRows.map((row, index) => ({
              ...row,
              rank: row.rank || index + 1,
              name: row.name || 'Unknown',
              total_modules: Math.max(1, row.total_modules ?? 1),
              days_since_enrollment: Math.max(1, row.days_since_enrollment ?? 1),
            })),
          );
          return;
        }
        try {
          const fallback = await gamificationApi.leaderboard(200);
          if (cancelled) return;
          if (fallback?.length) {
            setLeaderboardData(mapGamificationToHatch(fallback));
            setLoadError(null);
            return;
          }
        } catch {
          // Hatch error is the one we surface if both sources fail.
        }
        if (cancelled) return;
        setLeaderboardData([]);
        if (res.error) setLoadError(res.error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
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

  const snapshotKpi = useMemo((): SnapshotKpiItem[] => {
    const e = myEntry;

    const rankVal = e ? `#${e.rank}` : 'Not ranked';
    let rankHint = 'Complete a scored practice run to appear';
    let rankClass = 'text-[color:var(--t2)]';
    if (e) {
      if (e.change > 0) {
        rankHint = `Up ${e.change} spot${e.change === 1 ? '' : 's'}`;
        rankClass = 'text-[color:var(--g)]';
      } else if (e.change < 0) {
        rankHint = `Down ${Math.abs(e.change)}`;
        rankClass = 'text-red-400';
      } else {
        rankHint = 'No change this period';
      }
    }

    const xpAmount = Math.max(e?.hatch_xp ?? 0, summary?.xp_total ?? 0);
    const xpVal = xpAmount > 0 ? xpAmount.toLocaleString() : '0';
    const xpHint = xpAmount > 0 ? 'Lifetime XP' : 'Earn XP from scored practice';
    const xpClass = 'text-[color:var(--t2)]';

    const readVal = e ? `${Math.round(e.quiz_avg_score)}%` : '0%';
    let readHint = 'Score scenarios to track readiness';
    let readClass = 'text-[color:var(--t2)]';
    if (e) {
      if (e.quiz_avg_score >= 75) {
        readHint = 'Strong readiness';
        readClass = 'text-[color:var(--g)]';
      } else if (e.quiz_avg_score >= 55) {
        readHint = 'Solid progress';
        readClass = 'text-[color:var(--blue)]';
      } else {
        readHint = 'Room to climb';
        readClass = 'text-amber-700 dark:text-amber-300/90';
      }
    }

    const scenariosDone = Math.max(
      e?.modules_completed ?? 0,
      e?.blocks_completed ?? 0,
      summary?.total_sessions ?? 0,
    );
    const scenVal = scenariosDone > 0 ? String(scenariosDone) : '0';
    const scenHint =
      e && e.total_modules > 0 && e.modules_completed > 0 && e.modules_completed <= e.total_modules
        ? `${Math.round((e.modules_completed / e.total_modules) * 100)}% of catalog done`
        : scenariosDone > 0
          ? 'Scored practice sessions'
          : 'Start your first scenario';
    const scenClass = !e && scenariosDone === 0
      ? 'text-[color:var(--t2)]'
      : scenariosDone >= 20
        ? 'text-[color:var(--g)]'
        : scenariosDone >= 5
          ? 'text-[color:var(--t2)]'
          : 'text-amber-700 dark:text-amber-300/90';

    return [
      {
        name: 'Your rank',
        value: rankVal,
        hint: rankHint,
        hintClass: rankClass,
        isEmpty: !e,
        Icon: Trophy,
        iconShell: REP_KPI_ICON_SHELL.orange,
      },
      {
        name: 'Hatch XP',
        value: xpVal,
        hint: xpHint,
        hintClass: xpClass,
        isEmpty: xpAmount <= 0,
        Icon: Zap,
        iconShell: REP_KPI_ICON_SHELL.sky,
      },
      {
        name: 'Readiness',
        value: readVal,
        hint: readHint,
        hintClass: readClass,
        isEmpty: !e,
        Icon: Gauge,
        iconShell: REP_KPI_ICON_SHELL.violet,
      },
      {
        name: 'Scenarios done',
        value: scenVal,
        hint: scenHint,
        hintClass: scenClass,
        isEmpty: scenariosDone === 0,
        Icon: BookOpen,
        iconShell: REP_KPI_ICON_SHELL.neutral,
      },
    ];
  }, [myEntry, summary?.xp_total, summary?.total_sessions]);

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
      <HatchLearnDashboardShell>
        <HatchLearnLeaderboardSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        <RepPageHeader
          roleLabel="Analytics"
          pageTitle="Leaderboard"
          subtitle="See how you stack up on XP, readiness, and scenarios — then tap anyone to compare playbooks."
          belowSubtitle={
            <>
              <Link
                href={REP_HOME_PROGRAMS_PATH}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                  'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                )}
              >
                <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                Course
                <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
              </Link>
              <Link
                href="/hatch/learn/analytics"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                  'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                )}
              >
                <BarChart3 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                Analytics
                <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
              </Link>
              <Link
                href="/hatch/learn/history"
                className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
              >
                History
              </Link>
            </>
          }
          actions={
            <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t2)]">
              {leaderboardData.length === 0
                ? 'Waiting for first results'
                : `${leaderboardData.length} learner${leaderboardData.length !== 1 ? 's' : ''} ranked`}
            </span>
          }
        />

        {loadError ? (
          <div
            className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-900 dark:text-amber-100"
            role="alert"
          >
            Could not load leaderboard rankings ({loadError}). Try refreshing the page.
          </div>
        ) : null}

        <section aria-label="Summary metrics">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {snapshotKpi.map((item) => {
              const Icon = item.Icon;
              return (
                <article key={item.name} className={KPI_TILE}>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                        {item.name}
                      </dt>
                      <div
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl',
                          item.iconShell,
                        )}
                        aria-hidden
                      >
                        <Icon className="size-[18px]" strokeWidth={2} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <dd
                        className={cn(
                          '[font-variant-numeric:tabular-nums]',
                          item.isEmpty
                            ? 'text-[1.35rem] font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t2)]'
                            : 'text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)]',
                        )}
                      >
                        {item.value}
                      </dd>
                      {item.isEmpty ? (
                        <p className="text-[12px] leading-snug text-[color:var(--t2)]">{item.hint}</p>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                            item.hintClass,
                          )}
                        >
                          {item.hint}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </dl>
        </section>

        {top3.length > 0 && (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Podium</p>
              <h2 className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">Top three right now</h2>
              <p className="mt-1 max-w-xl text-[12px] leading-snug text-[color:var(--t2)]">
                Tap a podium card to open a side-by-side coaching profile.
              </p>
            </div>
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

        <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, 'space-y-0 overflow-hidden p-0')}>
          <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Full leaderboard</h2>
                <p className="mt-1 max-w-xl text-[12px] leading-snug text-[color:var(--t2)]">
                  Search by name or open a row for a side-by-side coaching compare.
                </p>
              </div>
              <div className="relative w-full sm:max-w-[280px]">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" aria-hidden />
                <input
                  type="search"
                  placeholder="Search learners…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t2)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div
              className={cn(
                'overflow-y-auto',
                filteredRows.length === 0 ? 'min-h-[280px]' : 'min-h-[520px] max-h-[520px]',
              )}
            >
              {filteredRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-white/[0.04] ring-1 ring-inset ring-[color:var(--line2)]">
                    <Trophy className="size-5 text-[color:var(--t2)]" aria-hidden />
                  </div>
                  <p className="text-[14px] font-semibold text-[color:var(--t1)]">
                    {searchQuery ? `No results for "${searchQuery}"` : 'No rankings yet'}
                  </p>
                  <p className="mt-1.5 max-w-sm text-[13px] leading-snug text-[color:var(--t2)]">
                    {searchQuery
                      ? 'Try a different name or clear the search.'
                      : 'Complete Hatch learning and scored practice to appear on the board.'}
                  </p>
                  {!searchQuery && (
                    <Link
                      href={REP_HOME_PROGRAMS_PATH}
                      className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]"
                    >
                      <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                      Start learning
                    </Link>
                  )}
                </div>
              ) : (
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
                </tbody>
              </table>
              )}
            </div>
            {filteredRows.length > 0 && (
            <DataTablePagination
              currentPage={leaderboardPage}
              totalPages={totalPages}
              totalItems={filteredRows.length}
              itemsPerPage={LEADERBOARD_PER_PAGE}
              onPageChange={setLeaderboardPage}
              className="!rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-3 sm:flex-row [&_p]:text-[12px] [&_p]:text-[color:var(--t2)]"
            />
            )}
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
              <p className="py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load Hatch notes.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </HatchLearnDashboardShell>
  );
}