'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Clock,
  FileText,
  Search,
  BarChart2,
  BarChart3,
  Trophy,
  Layers,
  Headphones,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  X,
  GraduationCap,
  Play,
  Users,
} from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { authFetch } from '@/lib/api/authFetch';
import { isPracticeHistoryRow } from '@/features/training/fetchTrainingSessionsList';
import { CallAnalysisHistory } from '@/features/training/CallAnalysisHistory';
import {
  PracticeHistoryTabBar,
  parsePracticeHistoryTab,
  type PracticeHistoryTabId,
} from '@/features/training/PracticeHistoryTabBar';
import {
  trainingPracticeHistoryPaths,
  type TrainingPracticeHistoryVariant,
} from '@/features/training/trainingPracticeHistoryConfig';
import { fetchPickerReps, type PickerRep } from '@/features/teams/api';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CallRecordingReplay } from '@/features/training/components/CallRecordingReplay';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import {
  buildPracticeHistoryKpiPanels,
  type PracticeHistoryKpiName,
} from '@/features/training/practiceHistoryKpiPanels';
import {
  HATCH_ERROR_ALERT_BANNER_CLASS,
  HATCH_LEARN_LIST_PANEL_CLASS,
  REP_HATCH_SUMMARY_KPI_GRID_3,
  REP_KPI_ICON_SHELL,
} from '@/components/hatch/hatchUiTokens';

/** Subtle row / section rules — `--line` (5% white) reads grey, not bright. */
const LINE = 'border-[color:var(--line)]';

type SessionRecord = {
  id: string;
  title: string;
  dateLabel: string;
  dateMs: number | null;
  durationLabel: string;
  score: number | null;
  transcriptHref: string;
  feedbackHref: string;
  feedbackReady: boolean;
  processing: boolean;
  feedbackSnippet: string;
  hasRecording: boolean;
};

type SelectedRep = {
  userId: string;
  name: string;
};

function repDisplayName(r: PickerRep): string {
  return r.full_name?.trim() || r.email || 'Rep';
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

type SortKey = 'date' | 'score' | 'duration' | 'title';
type SortDir = 'asc' | 'desc';

function scoreBadgeClass(score: number | null) {
  if (score == null) return 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line)]';
  if (score >= 80) return 'bg-emerald-500/8 text-emerald-600 border-emerald-500/25 dark:text-emerald-400';
  if (score >= 60) return 'bg-[color:var(--blue)]/8 text-[color:var(--blue)] border-[color:var(--blue)]/25';
  return 'bg-rose-500/8 text-rose-600 border-rose-500/25 dark:text-rose-400';
}

function scoreBadgeLabel(score: number | null, processing?: boolean) {
  if (score == null) return processing ? 'Pending' : 'Unscored';
  if (score >= 80) return 'Strong';
  if (score >= 60) return 'On track';
  return 'Needs work';
}

function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '--';
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}m ${sec < 10 ? '0' : ''}${sec}s`;
}

function toSessionRecord(
  row: Record<string, unknown>,
  index: number,
  paths: ReturnType<typeof trainingPracticeHistoryPaths>,
): SessionRecord | null {
  const id = String(row.id ?? '');
  if (!id) return null;
  const dateRaw = String(row.completed_at ?? row.started_at ?? row.created_at ?? '');
  const dt = dateRaw ? new Date(dateRaw) : null;
  const title =
    (typeof row.module_name === 'string' && row.module_name) ||
    (typeof row.lead_name === 'string' && row.lead_name) ||
    (typeof row.persona_name === 'string' && row.persona_name) ||
    `Voice Session ${index + 1}`;
  const scoreRaw = row.overall_score ?? row.score;
  const score = typeof scoreRaw === 'number' ? Math.round(scoreRaw) : null;
  const analysisStatus = String(row.analysis_status ?? '').toLowerCase();
  const STALE_MS = 15 * 60 * 1000;
  const dateMs = dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : null;
  const stale = dateMs == null || Date.now() - dateMs > STALE_MS;
  const feedbackReady = analysisStatus === 'completed' || score != null;
  const meta = row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {};
  const hasRecording = Boolean(meta.recording && typeof meta.recording === 'object');
  const processing =
    !feedbackReady && analysisStatus !== 'unscored' && analysisStatus !== 'skipped' && !stale;
  return {
    id,
    title,
    dateLabel:
      dt && !Number.isNaN(dt.getTime())
        ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '--',
    dateMs,
    durationLabel: formatDuration(
      typeof row.duration_seconds === 'number' ? row.duration_seconds : undefined,
    ),
    score,
    transcriptHref: paths.transcriptHref(id),
    feedbackHref: paths.feedbackHref(id),
    feedbackReady,
    processing,
    feedbackSnippet:
      (typeof row.ai_headline === 'string' && row.ai_headline) ||
      (typeof row.summary === 'string' && row.summary) ||
      '',
    hasRecording,
  };
}

/* ── SORT BUTTON ── */
function SortBtn({
  col,
  current,
  dir,
  onSort,
  children,
}: {
  col: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  children: React.ReactNode;
}) {
  const active = col === current;
  return (
    <button
      type="button"
      onClick={() => onSort(col)}
      className={cn(
        'inline-flex items-center gap-1 text-sn-xs font-semibold uppercase tracking-[0.08em] transition-colors select-none whitespace-nowrap',
        active ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
      )}
    >
      {children}
      {active ? (
        dir === 'desc' ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronUp className="h-3 w-3 shrink-0" />
      ) : (
        <ArrowUpDown className="h-3 w-3 shrink-0 opacity-30" />
      )}
    </button>
  );
}

/* ── PAGE ── */
export function TrainingPracticeHistoryClient({
  variant = 'rep',
}: {
  variant?: TrainingPracticeHistoryVariant;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduceMotion = useReducedMotion();
  const paths = useMemo(() => trainingPracticeHistoryPaths(variant), [variant]);
  const isAdmin = variant === 'admin';
  const [historyTab, setHistoryTab] = useState<PracticeHistoryTabId>(() =>
    parsePracticeHistoryTab(searchParams.get('tab'), { allowTeam: isAdmin }),
  );
  const [selectedRep, setSelectedRep] = useState<SelectedRep | null>(null);
  const [repSearch, setRepSearch] = useState('');

  useEffect(() => {
    setHistoryTab(parsePracticeHistoryTab(searchParams.get('tab'), { allowTeam: isAdmin }));
  }, [searchParams, isAdmin]);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scoreBand, setScoreBand] = useState<'all' | 'strong' | 'mid' | 'low' | 'unscored'>('all');
  const [dateRange, setDateRange] = useState<'all' | '7d' | '30d'>('all');
  const [feedbackOnly, setFeedbackOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [replaySession, setReplaySession] = useState<SessionRecord | null>(null);
  const pageSize = 10;

  const sessionOwnerId =
    historyTab === 'team' && selectedRep ? selectedRep.userId : null;
  const loadSessions = historyTab === 'practice' || (historyTab === 'team' && Boolean(selectedRep));

  const repsQuery = useQuery({
    queryKey: ['practice-history-reps', repSearch],
    queryFn: async () => {
      const res = await fetchPickerReps({
        search: repSearch.trim() || undefined,
        page: 1,
        page_size: 20,
      });
      if (res.error) throw new Error(res.error || 'Failed to load reps');
      return res.data?.items ?? [];
    },
    enabled: isAdmin && historyTab === 'team',
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!loadSessions) {
      setSessions([]);
      setLoading(false);
      setPageError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setPageError(null);
      const qs = new URLSearchParams({ limit: '100' });
      if (sessionOwnerId) qs.set('user_id', sessionOwnerId);
      const res = await authFetch<unknown>(`/api/training/sessions?${qs.toString()}`);
      if (cancelled) return;
      if (res.error || !res.data) {
        setPageError(res.error || 'Failed to load sessions');
        setSessions([]);
        setLoading(false);
        return;
      }
      const list = Array.isArray(res.data)
        ? (res.data as Record<string, unknown>[])
        : Array.isArray((res.data as Record<string, unknown>).sessions)
          ? ((res.data as Record<string, unknown>).sessions as Record<string, unknown>[])
          : [];
      const mapped = list
        .filter(isPracticeHistoryRow)
        .filter((row) => {
          const meta = row.metadata;
          return !(
            meta &&
            typeof meta === 'object' &&
            (meta as Record<string, unknown>).mode === 'uploaded_call'
          );
        })
        .map((row, idx) => toSessionRecord(row, idx, paths))
        .filter((row): row is SessionRecord => Boolean(row));
      setSessions(mapped);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [paths, loadSessions, sessionOwnerId]);

  function setTab(next: PracticeHistoryTabId) {
    setHistoryTab(next);
    setCurrentPage(1);
    setPageError(null);
    const url =
      next === 'practice'
        ? paths.listHref
        : `${paths.listHref}?tab=${encodeURIComponent(next)}`;
    router.replace(url, { scroll: false });
  }

  const scored = sessions.filter((s) => s.score != null);
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, s) => sum + (s.score || 0), 0) / scored.length)
    : null;
  const bestScore = scored.length ? Math.max(...scored.map((s) => s.score || 0)) : null;

  const teamScope = historyTab === 'team' && selectedRep;
  const historyKpi = useMemo(
    () =>
      isAdmin
        ? [
            {
              name: 'Total sessions',
              value: String(sessions.length),
              change: sessions.length === 0
                ? 'None yet'
                : teamScope
                  ? `${selectedRep!.name}'s practice`
                  : 'Your practice runs',
              deltaClass: 'text-[color:var(--t2)]',
              Icon: Layers,
              iconShell: REP_KPI_ICON_SHELL.sky,
            },
            {
              name: 'Average score',
              value: avgScore == null ? '—' : String(avgScore),
              change:
                avgScore == null
                  ? 'Unscored runs'
                  : avgScore >= 80
                    ? 'Strong trend'
                    : avgScore >= 60
                      ? 'Solid'
                      : 'Needs coaching',
              deltaClass:
                avgScore == null
                  ? 'text-[color:var(--t2)]'
                  : avgScore >= 80
                    ? 'text-[color:var(--g)]'
                    : avgScore >= 60
                      ? 'text-[color:var(--blue)]'
                      : 'text-[color:var(--a)]',
              Icon: BarChart2,
              iconShell: REP_KPI_ICON_SHELL.violet,
            },
            {
              name: teamScope ? 'Best score' : 'Personal best',
              value: bestScore == null ? '—' : String(bestScore),
              change: bestScore == null ? 'No scored run yet' : 'Top result so far',
              deltaClass: bestScore != null ? 'text-[color:var(--g)]' : 'text-[color:var(--t2)]',
              Icon: Trophy,
              iconShell: REP_KPI_ICON_SHELL.orange,
            },
          ]
        : [
            {
              name: 'Total sessions',
              value: String(sessions.length),
              change: sessions.length === 0 ? 'None yet' : 'Saved in history',
              deltaClass: 'text-[color:var(--t2)]',
              Icon: Layers,
              iconShell: REP_KPI_ICON_SHELL.sky,
              href: '/home#rep-course-map',
              cta: 'Course hub',
            },
            {
              name: 'Average score',
              value: avgScore == null ? '0' : String(avgScore),
              change:
                avgScore == null
                  ? 'Unscored runs'
                  : avgScore >= 80
                    ? 'Strong trend'
                    : avgScore >= 60
                      ? 'Solid'
                      : 'Keep practicing',
              deltaClass:
                avgScore == null
                  ? 'text-[color:var(--t2)]'
                  : avgScore >= 80
                    ? 'text-[color:var(--g)]'
                    : avgScore >= 60
                      ? 'text-[color:var(--blue)]'
                      : 'text-amber-700 dark:text-amber-300/90',
              Icon: BarChart2,
              iconShell: REP_KPI_ICON_SHELL.violet,
              href: '/hatch/learn/analytics',
              cta: 'Analytics',
            },
            {
              name: 'Personal best',
              value: bestScore == null ? '0' : String(bestScore),
              change: bestScore == null ? 'Set a scored run' : 'Top result so far',
              deltaClass: bestScore != null ? 'text-[color:var(--g)]' : 'text-[color:var(--t2)]',
              Icon: Trophy,
              iconShell: REP_KPI_ICON_SHELL.orange,
              href: '/hatch/learn/leaderboard',
              cta: 'Leaderboard',
            },
          ],
    [sessions.length, avgScore, bestScore, isAdmin, teamScope, selectedRep],
  );

  const [openKpi, setOpenKpi] = useState<PracticeHistoryKpiName | null>(null);
  const kpiPanels = useMemo(() => buildPracticeHistoryKpiPanels(sessions), [sessions]);

  function handleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('desc'); }
    setCurrentPage(1);
  }

  function resetFilters() {
    setQuery(''); setScoreBand('all'); setDateRange('all');
    setFeedbackOnly(false); setCurrentPage(1);
  }

  const hasActiveFilters = query || scoreBand !== 'all' || dateRange !== 'all' || feedbackOnly;

  const filtered = useMemo(() => {
    const now = Date.now();
    const q = query.trim().toLowerCase();
    let list = sessions.filter((s) => {
      if (q && !s.title.toLowerCase().includes(q) && !s.feedbackSnippet.toLowerCase().includes(q)) return false;
      if (feedbackOnly && !s.feedbackReady) return false;
      if (scoreBand === 'strong' && (s.score == null || s.score < 80)) return false;
      if (scoreBand === 'mid' && (s.score == null || s.score < 60 || s.score > 79)) return false;
      if (scoreBand === 'low' && (s.score == null || s.score >= 60)) return false;
      if (scoreBand === 'unscored' && s.score != null) return false;
      if (dateRange !== 'all') {
        if (!s.dateMs) return false;
        const ms = dateRange === '7d' ? 7 * 86_400_000 : 30 * 86_400_000;
        if (now - s.dateMs > ms) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      let av: number | string = 0, bv: number | string = 0;
      if (sortKey === 'date') { av = a.dateMs ?? 0; bv = b.dateMs ?? 0; }
      if (sortKey === 'score') { av = a.score ?? -1; bv = b.score ?? -1; }
      if (sortKey === 'title') { av = a.title.toLowerCase(); bv = b.title.toLowerCase(); }
      if (typeof av === 'string')
        return sortDir === 'asc' ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return sortDir === 'asc' ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return list;
  }, [sessions, query, feedbackOnly, scoreBand, dateRange, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => { setCurrentPage(1); }, [query, scoreBand, dateRange, feedbackOnly]);

  const pageTitle =
    historyTab === 'calls'
      ? 'Call analysis'
      : historyTab === 'team'
        ? 'Team practice'
        : 'Practice history';

  const showSessionPanel =
    historyTab === 'practice' || (historyTab === 'team' && Boolean(selectedRep));
  const showFullSkeleton = loading && historyTab === 'practice';

  if (showFullSkeleton)
    return (
      <HatchLearnDashboardShell>
        <HatchLearnHistorySkeleton />
      </HatchLearnDashboardShell>
    );

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-6">
        {pageError && (
          <div className={HATCH_ERROR_ALERT_BANNER_CLASS} role="alert">
            {pageError}
          </div>
        )}

        <RepPageHeader
          roleLabel="Practice"
          pageTitle={pageTitle}
          belowSubtitle={
            isAdmin ? (
              <p className="max-w-xl text-sn-sm text-[color:var(--t2)]">
                {historyTab === 'team'
                  ? 'Search a rep to review transcripts, coaching, and call replays.'
                  : historyTab === 'calls'
                    ? 'Uploaded call reviews and coaching notes.'
                    : 'Your Training Hub practice sessions, scores, and coaching.'}
              </p>
            ) : (
              <>
                <Link
                  href="/home#rep-course-map"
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
                  href="/hatch/learn/leaderboard"
                  className="inline-flex h-8 items-center rounded-lg px-3 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
                >
                  Leaderboard
                </Link>
              </>
            )
          }
          actions={
            showSessionPanel && !loading ? (
              <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-semibold text-[color:var(--t2)]">
                {sessions.length} session{sessions.length !== 1 ? 's' : ''}
              </span>
            ) : undefined
          }
        />

        <PracticeHistoryTabBar
          active={historyTab}
          onChange={setTab}
          showTeamTab={isAdmin}
        />

        {historyTab === 'calls' ? (
          <CallAnalysisHistory returnTo={`${paths.listHref}?tab=calls`} />
        ) : null}

        {historyTab === 'team' && isAdmin ? (
          <motion.section
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 sm:p-5"
            aria-label="Choose a rep"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Choose a rep</h2>
                <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
                  Review their practice calls, transcripts, and coaching.
                </p>
              </div>
              {selectedRep ? (
                <button
                  type="button"
                  onClick={() => setSelectedRep(null)}
                  className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Clear selection
                </button>
              ) : null}
            </div>

            {selectedRep ? (
              <div className="mt-4 flex items-center gap-3 rounded-[12px] border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-3.5 py-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--s1)] text-sn-sm font-bold text-[color:var(--t1)]">
                  {initials(selectedRep.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                    {selectedRep.name}
                  </p>
                  <p className="text-sn-xs text-[color:var(--t2)]">Showing this rep’s practice history</p>
                </div>
              </div>
            ) : (
              <>
                <div className="relative mt-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                    aria-hidden
                  />
                  <input
                    value={repSearch}
                    onChange={(e) => setRepSearch(e.target.value)}
                    placeholder="Search reps by name or email"
                    className="h-10 w-full rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25"
                  />
                </div>
                <div className="mt-3 max-h-64 overflow-y-auto overscroll-contain rounded-[12px] border border-[color:var(--line2)]">
                  {repsQuery.isLoading ? (
                    <div className="space-y-2 p-3" aria-busy>
                      <div className="h-12 sn-sk rounded-lg" />
                      <div className="h-12 sn-sk rounded-lg" />
                    </div>
                  ) : (repsQuery.data ?? []).length === 0 ? (
                    <div className="flex flex-col items-center px-4 py-10 text-center">
                      <Users className="mb-2 size-5 text-[color:var(--t3)]" aria-hidden />
                      <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No reps found</p>
                      <p className="mt-1 max-w-sm text-sn-xs text-[color:var(--t2)]">
                        Invite teammates first, then search here to review their practice.
                      </p>
                      <Link
                        href="/team/invite"
                        className="mt-3 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                      >
                        Invite members
                      </Link>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[color:var(--line2)]">
                      {(repsQuery.data ?? []).map((r) => {
                        const name = repDisplayName(r);
                        return (
                          <li key={r.user_id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRep({ userId: r.user_id, name });
                                setCurrentPage(1);
                              }}
                              className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[color:var(--s3)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/35"
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--t1)]">
                                {initials(name)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                                  {name}
                                </span>
                                <span className="block truncate text-sn-xs text-[color:var(--t3)]">
                                  {r.email || r.role}
                                </span>
                              </span>
                              <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </motion.section>
        ) : null}

        {showSessionPanel && !loading && sessions.length > 0 ? (
        <section aria-label="Summary metrics">
          <div className={REP_HATCH_SUMMARY_KPI_GRID_3}>
            {historyKpi.map((item, i) => (
              <WorkspaceKpiStatisticCard
                key={item.name}
                title={item.name}
                valueDisplay={String(item.value)}
                priorDisplay={item.change}
                headerIcon={item.Icon}
                headerIconShellClassName={item.iconShell}
                onClick={() => setOpenKpi(item.name as PracticeHistoryKpiName)}
                selected={openKpi === item.name}
                motionDelayMs={70 + i * 75}
              />
            ))}
          </div>
          <AnalyticsNumberBreakdown
            open={openKpi != null}
            onClose={() => setOpenKpi(null)}
            panel={openKpi ? kpiPanels[openKpi] : null}
          />
        </section>
        ) : null}

        {historyTab === 'team' && !selectedRep ? null : loading && historyTab === 'team' ? (
          <div className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5" aria-busy>
            <div className="h-8 w-40 sn-sk rounded-lg" />
            <div className="h-14 sn-sk rounded-xl" />
            <div className="h-14 sn-sk rounded-xl" />
          </div>
        ) : showSessionPanel && sessions.length === 0 && !pageError ? (
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line2)]', 'px-8 py-20 text-center')}>
            <div className={cn('mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border bg-[color:var(--s3)]', LINE)}>
              <Headphones className="h-5 w-5 text-[color:var(--t2)]" />
            </div>
            <h2 className="sn-empty-title text-[color:var(--t1)]">
              {teamScope ? 'No practice for this rep yet' : 'No practice history yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sn-sm leading-relaxed text-[color:var(--t2)]">
              {teamScope
                ? 'When they complete Training Hub practice, their sessions will show up here for review.'
                : isAdmin
                  ? 'Complete a Training Hub practice call to see scores and coaching here.'
                  : 'Complete a voice exercise or start a practice call to see your sessions here.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {!isAdmin ? (
                <Link
                  href="/home#rep-course-map"
                  className={cn(
                    'inline-flex items-center rounded-lg border bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]',
                    LINE,
                  )}
                >
                  Go to modules
                </Link>
              ) : null}
              {!teamScope ? (
                <Link
                  href={paths.practiceHref}
                  className="inline-flex items-center rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-medium text-white transition-colors hover:bg-[color:var(--blue-h)]"
                >
                  {isAdmin ? 'Open Training Hub' : 'Start a practice call'}
                </Link>
              ) : null}
            </div>
          </div>
        ) : showSessionPanel && sessions.length > 0 ? (
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line2)]', 'overflow-hidden')}>

            {/* ── TOOLBAR ── */}
            <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-4 sm:px-5">
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">
                    {teamScope ? `${selectedRep!.name}'s sessions` : 'All sessions'}
                  </h2>
                  <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                    Open transcript, replay, or coaching for any row
                  </p>
                </div>
              </div>
              <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center', 'sm:gap-4')}>
              {/* Search */}
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search sessions…"
                  className={cn(
                    'h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-8 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)] transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
                  )}
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
                  className={cn(
                    'h-10 cursor-pointer rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
                  )}
                >
                  <option value="all">All time</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>

                <select
                  value={scoreBand}
                  onChange={(e) => setScoreBand(e.target.value as typeof scoreBand)}
                  className={cn(
                    'h-10 min-w-[140px] cursor-pointer rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
                  )}
                >
                  <option value="all">All scores</option>
                  <option value="strong">Strong (80+)</option>
                  <option value="mid">On track (60–79)</option>
                  <option value="low">Needs work (&lt;60)</option>
                  <option value="unscored">Unscored</option>
                </select>

                <button
                  type="button"
                  onClick={() => setFeedbackOnly((v) => !v)}
                  className={cn(
                    'inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-sn-sm font-medium transition-colors whitespace-nowrap',
                    feedbackOnly
                      ? 'border-[color:var(--blue)]/35 bg-[color:var(--blue)]/12 text-[color:var(--blue)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
                  )}
                >
                  Feedback ready
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-10 items-center gap-1 rounded-[10px] px-2.5 text-sn-xs text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {/* Count */}
              <span className="shrink-0 whitespace-nowrap text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
                {filtered.length} result{filtered.length !== 1 ? 's' : ''}
              </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className={cn('mb-3 flex h-10 w-10 items-center justify-center rounded-lg border bg-[color:var(--s3)]', LINE)}>
                    <Search className="h-4 w-4 text-[color:var(--t2)]" />
                  </div>
                  <p className="text-sn-base font-semibold text-[color:var(--t1)]">No results</p>
                  <p className="mt-1.5 max-w-xs text-sn-sm leading-relaxed text-[color:var(--t2)]">
                    Try adjusting your filters or clearing your search.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className={cn(
                      'mt-5 rounded-lg border bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]',
                      LINE,
                    )}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.table
                    key={`${safePage}-${sortKey}-${sortDir}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="w-full min-w-[44rem] border-collapse text-left"
                  >
                    <thead>
                      <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                        <th className="px-4 py-2.5 sm:px-5">
                          <SortBtn col="title" current={sortKey} dir={sortDir} onSort={handleSort}>
                            Session
                          </SortBtn>
                        </th>
                        <th className="px-3 py-2.5">
                          <SortBtn col="date" current={sortKey} dir={sortDir} onSort={handleSort}>
                            Date
                          </SortBtn>
                        </th>
                        <th className="px-3 py-2.5">
                          <SortBtn col="score" current={sortKey} dir={sortDir} onSort={handleSort}>
                            Score
                          </SortBtn>
                        </th>
                        <th className="px-3 py-2.5">Duration</th>
                        <th className="px-4 py-2.5 text-right sm:px-5">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((session, rowIdx) => (
                        <motion.tr
                          key={session.id}
                          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.24,
                            delay: reduceMotion ? 0 : Math.min(rowIdx, 8) * 0.03,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="border-b border-[color:var(--line2)] last:border-0 transition-colors hover:bg-[color:var(--s3)]/40"
                        >
                          <td className="max-w-[18rem] px-4 py-3.5 sm:px-5">
                            <div className="flex min-w-0 items-center gap-2">
                              <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                                {session.title}
                              </p>
                              {session.hasRecording ? (
                                <Headphones
                                  className="size-3.5 shrink-0 text-[color:var(--blue)]"
                                  aria-label="Call recording saved"
                                />
                              ) : null}
                              {!session.feedbackReady ? (
                                <span className="shrink-0 rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                                  {session.processing ? 'Processing' : 'Unscored'}
                                </span>
                              ) : null}
                            </div>
                            {session.feedbackSnippet ? (
                              <p className="mt-0.5 truncate text-sn-xs text-[color:var(--t2)]">
                                {session.feedbackSnippet}
                              </p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 text-sn-sm tabular-nums text-[color:var(--t2)]">
                            {session.dateLabel}
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1',
                                scoreBadgeClass(session.score),
                              )}
                            >
                              <span className="text-sn-sm font-bold tabular-nums leading-none">
                                {session.score ?? '—'}
                              </span>
                              <span className="h-3 w-px bg-current opacity-25" aria-hidden />
                              <span className="text-[11px] font-medium leading-none">
                                {scoreBadgeLabel(session.score, session.processing)}
                              </span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 text-sn-sm tabular-nums text-[color:var(--t2)]">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="size-3 opacity-50" aria-hidden />
                              {session.durationLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 sm:px-5">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {(isAdmin || teamScope) ? (
                                <Link
                                  href={session.transcriptHref}
                                  className={cn(
                                    'inline-flex h-8 items-center gap-1.5 rounded-[10px] border bg-[color:var(--s1)] px-2.5 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
                                    LINE,
                                  )}
                                >
                                  <FileText className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                                  Transcript
                                </Link>
                              ) : null}
                              {session.hasRecording ? (
                                <button
                                  type="button"
                                  onClick={() => setReplaySession(session)}
                                  className={cn(
                                    'inline-flex h-8 items-center gap-1.5 rounded-[10px] border bg-[color:var(--s1)] px-2.5 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
                                    LINE,
                                  )}
                                >
                                  <Play className="size-3 text-[color:var(--blue)]" fill="currentColor" aria-hidden />
                                  Replay
                                </button>
                              ) : null}
                              <Link
                                href={session.feedbackHref}
                                className="inline-flex h-8 items-center rounded-[10px] bg-[color:var(--blue)] px-2.5 text-sn-xs font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                              >
                                Coaching
                              </Link>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </motion.table>
                </AnimatePresence>
              )}
            </div>

            {/* ── PAGINATION ── */}
            {filtered.length > 0 && (
              <div className="flex items-center justify-between border-t border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-3 sm:px-6">
                <p className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30',
                      LINE,
                    )}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                    .reduce<(number | '…')[]>((acc, p, i, arr) => {
                      if (i > 0 && typeof arr[i - 1] === 'number' && (p as number) - (arr[i - 1] as number) > 1)
                        acc.push('…');
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, i) =>
                      p === '…' ? (
                        <span key={`ellipsis-${i}`} className="w-7 text-center text-sn-xs text-[color:var(--t2)]">…</span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCurrentPage(p as number)}
                          className={cn(
                            'inline-flex h-8 w-8 items-center justify-center rounded-lg text-sn-xs font-medium tabular-nums transition-colors',
                            safePage === p
                              ? 'bg-[color:var(--blue)] text-white'
                              : cn('border bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]', LINE),
                          )}
                        >
                          {p}
                        </button>
                      ),
                    )}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30',
                      LINE,
                    )}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <Dialog open={replaySession != null} onOpenChange={(open) => !open && setReplaySession(null)}>
        <DialogContent placement="right" className="sn-dashboard-readable overflow-hidden">
          {replaySession ? (
            <>
              <DialogHeader className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s1)] px-6 pb-5 pt-6 pr-14 text-left">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                  <Headphones className="h-3.5 w-3.5" aria-hidden />
                  Call replay
                </p>
                <DialogTitle className="mt-1.5 truncate text-lg font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                  {replaySession.title}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1',
                        scoreBadgeClass(replaySession.score),
                      )}
                    >
                      <span className="text-sn-sm font-bold tabular-nums leading-none">{replaySession.score ?? '—'}</span>
                      <span className="h-3 w-px bg-current opacity-25" aria-hidden />
                      <span className="text-[11px] font-medium leading-none">
                        {scoreBadgeLabel(replaySession.score, replaySession.processing)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]">
                      {replaySession.dateLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[color:var(--t2)]">
                      <Clock className="h-3 w-3 opacity-60" aria-hidden />
                      {replaySession.durationLabel}
                    </span>
                  </div>
                </DialogDescription>
              </DialogHeader>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                <CallRecordingReplay sessionId={replaySession.id} personaName={replaySession.title} compact />
              </div>

              <div className="shrink-0 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4">
                <Link
                  href={`${replaySession.feedbackHref}#recording`}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                >
                  Open full coaching
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </HatchLearnDashboardShell>
  );
}
