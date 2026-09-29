'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  Search,
  Zap,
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
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { InsightSidePanel } from '@/components/analytics/InsightSidePanel';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import {
  HATCH_LEARN_LIST_PANEL_CLASS,
  HATCH_LEARN_TABLE_CELL_PAD_CLASS,
  HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
  HATCH_LEARN_TABLE_THEAD_STICKY_CLASS,
  REP_KPI_ICON_SHELL,
  hatchLearnTableBodyRowClass,
} from '@/components/hatch/hatchUiTokens';
import { PODIUM_CARD_BASE, PODIUM_THEME } from '@/features/leaderboard/podiumTheme';
import {
  buildHatchInsightAxes,
  buildHatchRankInsightPayload,
  hatchRowToInsightStats,
  HatchLeaderboardDrawerContent,
  LeaderboardInsightStats,
  RankInsight,
} from '@/features/leaderboard/rankInsight';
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
  scored_sessions?: number;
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
  target_stats?: LeaderboardInsightStats | null;
  viewer_stats?: LeaderboardInsightStats | null;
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

function leaderboardKpiInsight(
  name: string | null,
  entry: HatchLeaderboardEntry | undefined,
  boardSize: number,
): { value: string; summary: string; facts: { label: string; detail: string }[]; learnTitle: string; learn: string[] } {
  const rank = entry ? `#${entry.rank}` : 'Not ranked';
  const xp = Math.max(entry?.hatch_xp ?? 0, 0).toLocaleString();
  const readiness = entry ? `${Math.round(entry.quiz_avg_score)}%` : '0%';
  const scenarios = String(Math.max(entry?.scored_sessions ?? 0, entry?.modules_completed ?? 0));

  if (name === 'Training XP') {
    return {
      value: xp,
      summary: 'Training XP is earned from scored practice. Rank on this board follows XP, so finished scenarios are what move you up.',
      facts: [
        { label: 'Lifetime XP', detail: xp },
        { label: 'Scenarios scored', detail: scenarios },
        { label: 'Your rank', detail: rank },
      ],
      learnTitle: 'What to do',
      learn: [
        'Complete the next scenario in your current module. A scored finish adds XP.',
        'Practice on consecutive days. A streak keeps new XP landing on the board.',
      ],
    };
  }
  if (name === 'Readiness') {
    return {
      value: readiness,
      summary: 'Readiness is the average score across scenarios you have already finished. It is separate from how many scenarios you have done.',
      facts: [
        { label: 'Average score', detail: readiness },
        { label: 'Scenarios in the average', detail: scenarios },
        { label: 'Your rank', detail: rank },
      ],
      learnTitle: 'What to do',
      learn: [
        'Replay a scenario you know and beat your last score. That raises the average.',
        'Finish the next lesson so a new result is included in readiness.',
      ],
    };
  }
  if (name === 'Scenarios done') {
    return {
      value: scenarios,
      summary: 'This is how many scored practice runs count toward the board. Each one can add XP and update readiness.',
      facts: [
        { label: 'Scenarios scored', detail: scenarios },
        entry && entry.total_modules > 0
          ? { label: 'Modules finished', detail: `${entry.modules_completed} of ${entry.total_modules}` }
          : { label: 'People on the board', detail: String(boardSize) },
      ],
      learnTitle: 'What to do',
      learn: [
        'Open the next scenario and finish it. Rank, XP, and readiness all update from that result.',
      ],
    };
  }
  return {
    value: rank,
    summary: entry
      ? `You are #${entry.rank} of ${boardSize} because training XP from scored practice sets the order. Higher XP sits higher on the board.`
      : 'You are not on the board yet. One scored scenario is enough to take a rank.',
    facts: [
      { label: 'Rank', detail: rank },
      { label: 'People on the board', detail: String(boardSize) },
      { label: 'Training XP', detail: xp },
      ...(entry && entry.change > 0 ? [{ label: 'Movement', detail: `Up ${entry.change}` }] : []),
    ],
    learnTitle: 'What to do',
    learn: entry
      ? [
          'Score the next scenario. New XP is what changes this rank.',
          entry.streak > 0
            ? `Keep the ${entry.streak}-day streak so practice stays on the board.`
            : 'Practice again tomorrow. A streak is the simplest way to keep adding XP.',
        ]
      : ['Start a scenario and finish it. Your rank appears as soon as the score is in.'],
  };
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

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(PODIUM_CARD_BASE, theme.card, theme.shell, isMe && theme.youRing)}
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
        {isMe && (
          <span className={cn('ml-auto rounded-full px-2.5 py-0.5 text-sn-xs font-bold uppercase tracking-wide', theme.youBadge)}>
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
            <p className="mt-0.5 text-sn-xs text-muted-foreground">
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
          <span className="font-medium text-muted-foreground">Training XP</span>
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

  return (
    <div
      className={cn(PODIUM_CARD_BASE, theme.card, 'justify-center', theme.shell)}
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
      modules_completed: 0,
      quiz_avg_score: row.average_score || 0,
      hatch_xp: row.xp_total || 0,
      blocks_completed: 0,
      streak: row.streak_current || 0,
      change: 0,
      total_modules: 0,
      scored_sessions: sessions,
      days_since_enrollment: 1,
    };
  });
}

function scenarioCount(row: HatchLeaderboardEntry) {
  if (row.scored_sessions && row.scored_sessions > 0) return row.scored_sessions;
  return row.modules_completed;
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
  const [rankInsight, setRankInsight] = useState<RankInsight | null>(null);
  const [insightLoadError, setInsightLoadError] = useState<string | null>(null);
  const [isSelfInsight, setIsSelfInsight] = useState(false);
  const [peerLoading, setPeerLoading] = useState(false);
  const [selectedRow, setSelectedRow] = useState<HatchLeaderboardEntry | null>(null);
  const [selectedKpi, setSelectedKpi] = useState<string | null>(null);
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
              modules_completed: row.modules_completed ?? 0,
              total_modules: row.total_modules ?? 0,
              scored_sessions: row.scored_sessions ?? 0,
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
      e?.scored_sessions ?? 0,
      e?.modules_completed ?? 0,
      summary?.total_sessions ?? 0,
    );
    const scenVal = scenariosDone > 0 ? String(scenariosDone) : '0';
    const scenHint =
      e && e.total_modules > 0
        ? `${e.modules_completed}/${e.total_modules} modules complete`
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
        name: 'Training XP',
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
    const viewingSelf = row.user_id === user?.id;
    setSelectedRow(row);
    setPeerInsight(null);
    setRankInsight(null);
    setInsightLoadError(null);
    setIsSelfInsight(viewingSelf);
    setPeerOpen(true);
    (async () => {
      setPeerLoading(true);
      if (viewingSelf) {
        const cohort = leaderboardData.filter((entry) => entry.user_id !== row.user_id).slice(0, 12);
        const axes = cohort.length ? buildHatchInsightAxes(row, cohort) : [];
        const res = await api.post<RankInsight>('/api/hatch/leaderboard/insights/rank', buildHatchRankInsightPayload(row, axes));
        if (res.data) setRankInsight(res.data);
        else setInsightLoadError(res.error ?? 'Could not load your profile');
      } else {
        const res = await api.post<PeerInsightResponse>('/api/hatch/leaderboard/insights/peer', { target_user_id: row.user_id });
        if (res.data) setPeerInsight(res.data);
        else setInsightLoadError(res.error ?? 'Could not load learner profile');
      }
      setPeerLoading(false);
    })();
  }, [leaderboardData, user?.id]);

  const closePeerProfile = useCallback(() => {
    setPeerOpen(false);
    setSelectedRow(null);
    setPeerInsight(null);
    setRankInsight(null);
    setInsightLoadError(null);
    setIsSelfInsight(false);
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
          roleLabel="Leaderboard"
          pageTitle="Leaderboard"
          belowSubtitle={
            <>
              <Link
                href={REP_HOME_PROGRAMS_PATH}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-semibold text-[color:var(--t1)]',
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
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-semibold text-[color:var(--t1)]',
                  'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                )}
              >
                <BarChart3 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                Analytics
                <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
              </Link>
              <Link
                href="/hatch/learn/history"
                className="inline-flex h-8 items-center rounded-lg px-3 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
              >
                History
              </Link>
            </>
          }
          actions={
            <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-semibold text-[color:var(--t2)]">
              {leaderboardData.length === 0
                ? 'Waiting for first results'
                : `${leaderboardData.length} learner${leaderboardData.length !== 1 ? 's' : ''} ranked`}
            </span>
          }
        />

        {loadError ? (
          <div
            className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sn-sm text-amber-900 dark:text-amber-100"
            role="alert"
          >
            Could not load leaderboard rankings ({loadError}). Try refreshing the page.
          </div>
        ) : null}

        <section aria-label="Sales Podium" className="space-y-4">
          <h2 className="text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Sales Podium</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {snapshotKpi.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSelectedKpi(item.name)}
                  className={cn(KPI_TILE, 'text-left', selectedKpi === item.name && 'border-[color:var(--blue)]')}
                  aria-pressed={selectedKpi === item.name}
                >
                  <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="min-w-0 flex-1 text-sn-sm font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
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
                        <p className="text-sn-xs leading-snug text-[color:var(--t2)]">{item.hint}</p>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-sn-xs font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                            item.hintClass,
                          )}
                        >
                          {item.hint}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {top3.length > 0 && (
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
          )}
        </section>

        <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, 'space-y-0 overflow-hidden p-0')}>
          <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Full leaderboard</h2>
              </div>
              <div className="relative w-full sm:max-w-[280px]">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" aria-hidden />
                <input
                  type="search"
                  placeholder="Search learners…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t2)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25"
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
                  <p className="text-sn-base font-semibold text-[color:var(--t1)]">
                    {searchQuery ? `No results for "${searchQuery}"` : 'No rankings yet'}
                  </p>
                  <p className="mt-1.5 max-w-sm text-sn-sm leading-snug text-[color:var(--t2)]">
                    {searchQuery
                      ? 'Try a different name or clear the search.'
                      : 'Complete Hatch learning and scored practice to appear on the board.'}
                  </p>
                  {!searchQuery && (
                    <Link
                      href={REP_HOME_PROGRAMS_PATH}
                      className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]"
                    >
                      <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                      Start learning
                    </Link>
                  )}
                </div>
              ) : (
              <table className="sn-table-05 w-full min-w-[760px] border-collapse text-left text-sn-sm text-[color:var(--t1)]">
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
                              {isMe && <span className="ml-1.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]/80">You</span>}
                            </span>
                          </div>
                        </td>
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums text-[color:var(--t2)]')}>{scenarioCount(row)}</td>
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
              className="px-1"
            />
            )}
          </div>
        </div>
      </div>

      <InsightSidePanel
        open={selectedKpi != null}
        onClose={() => setSelectedKpi(null)}
        title={selectedKpi ?? ''}
        {...leaderboardKpiInsight(selectedKpi, myEntry, leaderboardData.length)}
      />

      <OwnerSideDrawer
        open={peerOpen}
        onClose={closePeerProfile}
        title={selectedRow?.name ?? peerInsight?.target_name ?? 'Learner profile'}
        subtitle={
          peerLoading
            ? 'Loading…'
            : isSelfInsight
              ? rankInsight?.subtitle || (selectedRow ? `#${selectedRow.rank} on the board · Your snapshot` : 'Your Hatch snapshot')
              : peerInsight?.target_rank != null
                ? `#${peerInsight.target_rank} on the board · Peer snapshot`
                : 'Training signals & Hatch notes'
        }
        widthClassName="max-w-xl"
      >
        <HatchLeaderboardDrawerContent
          loading={peerLoading}
          stats={
            selectedRow
              ? (isSelfInsight ? rankInsight?.stats : peerInsight?.target_stats) ?? hatchRowToInsightStats(selectedRow)
              : null
          }
          isSelf={isSelfInsight}
          rankInsight={rankInsight}
          peerInsight={peerInsight}
          error={insightLoadError}
        />
      </OwnerSideDrawer>
    </HatchLearnDashboardShell>
  );
}