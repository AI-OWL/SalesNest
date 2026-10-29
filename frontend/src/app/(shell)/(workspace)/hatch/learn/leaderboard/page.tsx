'use client';

import Link from 'next/link';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Zap,
  Trophy,
  Gauge,
  BookOpen,
  ChevronRight,
  GraduationCap,
  BarChart3,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { gamificationApi } from '@/features/gamification/api';
import { HatchLearnLeaderboardSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { api } from '@/lib/api/authFetch';
import { InsightSidePanel } from '@/components/analytics/InsightSidePanel';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { RepLeaderboardSplit } from '@/features/leaderboard/RepLeaderboardSplit';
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

export default function HatchLeaderboardPage() {
  const { user } = useAuthStore();
  const { summary } = useGamificationStore();
  const [leaderboardData, setLeaderboardData] = useState<HatchLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedKpi, setSelectedKpi] = useState<string | null>(null);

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
  useEffect(() => {
    if (!filteredRows.length) return;
    if (selectedId && filteredRows.some((r) => r.user_id === selectedId)) return;
    setSelectedId((myEntry && filteredRows.includes(myEntry) ? myEntry : filteredRows[0]!).user_id);
  }, [filteredRows, selectedId, myEntry]);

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
        rankHint = 'One scored scenario can move you up';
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
        readHint = 'Building with every scenario';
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
        : 'text-[color:var(--t2)]';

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

        <section aria-label="Your ranking" className="space-y-4">
          <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
            {snapshotKpi.map((item, i) => (
              <WorkspaceKpiStatisticCard
                key={item.name}
                title={item.name}
                valueDisplay={String(item.value)}
                priorDisplay={item.hint}
                headerIcon={item.Icon}
                headerIconShellClassName={item.iconShell}
                onClick={() => setSelectedKpi(item.name)}
                selected={selectedKpi === item.name}
                motionDelayMs={70 + i * 75}
              />
            ))}
          </div>

        </section>

        <section aria-label="Leaderboard" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Full leaderboard</h2>
            <div className="relative w-full sm:max-w-[280px]">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" aria-hidden />
              <input
                type="search"
                placeholder="Search learners…"
                aria-label="Search learners"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t2)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25"
              />
            </div>
          </div>
          <RepLeaderboardSplit
            rows={filteredRows}
            board={leaderboardData}
            meId={user?.id ?? null}
            selectedId={selectedId}
            onSelect={setSelectedId}
            emptyState={
              <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[color:var(--line2)] px-6 py-16 text-center">
                <Trophy className="size-5 text-[color:var(--t2)]" aria-hidden />
                <p className="mt-3 text-sn-base font-semibold text-[color:var(--t1)]">
                  {searchQuery ? `No results for "${searchQuery}"` : 'No rankings yet'}
                </p>
                <p className="mt-1.5 max-w-sm text-sn-sm leading-snug text-[color:var(--t2)]">
                  {searchQuery
                    ? 'Try a different name or clear the search.'
                    : 'Complete your training and scored practice to appear on the board.'}
                </p>
                {!searchQuery && (
                  <Link
                    href={REP_HOME_PROGRAMS_PATH}
                    className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Start learning
                  </Link>
                )}
              </div>
            }
          />
        </section>
      </div>

      <InsightSidePanel
        open={selectedKpi != null}
        onClose={() => setSelectedKpi(null)}
        title={selectedKpi ?? ''}
        {...leaderboardKpiInsight(selectedKpi, myEntry, leaderboardData.length)}
      />
    </HatchLearnDashboardShell>
  );
}