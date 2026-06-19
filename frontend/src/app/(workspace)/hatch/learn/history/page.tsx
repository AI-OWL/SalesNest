'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Clock,
  FileText,
  Search,
  Sparkles,
  BarChart2,
  BarChart3,
  Trophy,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  X,
  GraduationCap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HATCH_LEARN_LIST_PANEL_CLASS } from '@/components/hatch/hatchUiTokens';
import { CallCoachingReviewsPanel } from '@/features/call-capture/components/CallCoachingReviewsPanel';
import { CallCaptureIntegrationsHeaderAction } from '@/features/call-capture/components/CallCoachingHeaderActions';
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels';
import {
  HatchHistoryTabBar,
  parseHatchHistoryView,
  type HatchHistoryViewId,
} from '@/features/hatch/HatchHistoryTabBar';

/** Subtle row / section rules — `--line` (5% white) reads grey, not bright. */
const LINE = 'border-[color:var(--line)]';

/** Same KPI shell as Performance Report / leaderboard. */
const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

/** Enough room for Transcript + Coaching + gap without clipping. */
const HISTORY_GRID_COLS = '36px minmax(0,1fr) 100px 108px 84px minmax(248px,max-content)';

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
  feedbackSnippet: string;
};

type SortKey = 'date' | 'score' | 'duration' | 'title';
type SortDir = 'asc' | 'desc';

function scoreBadgeClass(score: number | null) {
  if (score == null) return 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line)]';
  if (score >= 80) return 'bg-emerald-500/8 text-emerald-500 border-emerald-500/20';
  if (score >= 60) return 'bg-[color:var(--blue)]/8 text-[color:var(--blue)] border-[color:var(--blue)]/20';
  return 'bg-red-400/8 text-red-400 border-red-400/20';
}

function scoreBadgeLabel(score: number | null) {
  if (score == null) return 'Pending';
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

function toSessionRecord(row: Record<string, unknown>, index: number): SessionRecord | null {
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
  return {
    id,
    title,
    dateLabel:
      dt && !Number.isNaN(dt.getTime())
        ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '--',
    dateMs: dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : null,
    durationLabel: formatDuration(
      typeof row.duration_seconds === 'number' ? row.duration_seconds : undefined,
    ),
    score,
    transcriptHref: `/hatch/learn/training/${id}/transcript`,
    feedbackHref: `/hatch/learn/history/${id}`,
    feedbackReady: analysisStatus === 'completed' || score != null,
    feedbackSnippet:
      (typeof row.ai_headline === 'string' && row.ai_headline) ||
      (typeof row.summary === 'string' && row.summary) ||
      '',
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
        'inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors select-none whitespace-nowrap',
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
function HatchLearnHistoryPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeView = parseHatchHistoryView(searchParams.get('view'));

  const switchView = useCallback(
    (view: HatchHistoryViewId) => {
      router.replace(
        view === 'calls' ? '/hatch/learn/history?view=calls' : '/hatch/learn/history',
        { scroll: false },
      );
    },
    [router],
  );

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
  const pageSize = 10;
  const rowMinH = 56;
  const tableBodyMinPx = pageSize * rowMinH;

  useEffect(() => {
    if (activeView !== 'practice') return;
    (async () => {
      setLoading(true);
      setPageError(null);
      const res = await authFetch<unknown>('/api/training/sessions?limit=100');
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
        .map((row, idx) => toSessionRecord(row, idx))
        .filter((row): row is SessionRecord => Boolean(row));
      setSessions(mapped);
      setLoading(false);
    })();
  }, [activeView]);

  const scored = sessions.filter((s) => s.score != null);
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, s) => sum + (s.score || 0), 0) / scored.length)
    : null;
  const bestScore = scored.length ? Math.max(...scored.map((s) => s.score || 0)) : null;

  const historyKpi = useMemo(
    () => [
      {
        name: 'Total sessions',
        value: String(sessions.length),
        change: sessions.length === 0 ? 'None yet' : 'Saved in history',
        deltaClass: 'text-[color:var(--t2)]',
        Icon: Layers,
        iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
        href: '/home#rep-course-map',
        cta: 'Course hub',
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
                : 'Keep practicing',
        deltaClass:
          avgScore == null
            ? 'text-[color:var(--t2)]'
            : avgScore >= 80
              ? 'text-[color:var(--g)]'
              : avgScore >= 60
                ? 'text-[color:var(--blue)]'
                : 'text-amber-200/90',
        Icon: BarChart2,
        iconShell:
          'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
        href: '/hatch/learn/analytics',
        cta: 'Analytics',
      },
      {
        name: 'Personal best',
        value: bestScore == null ? '—' : String(bestScore),
        change: bestScore == null ? 'Set a scored run' : 'Top result so far',
        deltaClass: bestScore != null ? 'text-[color:var(--g)]' : 'text-[color:var(--t2)]',
        Icon: Trophy,
        iconShell:
          'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
        href: '/hatch/learn/leaderboard',
        cta: 'Leaderboard',
      },
    ],
    [sessions.length, avgScore, bestScore],
  );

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

  const historyHeader = activeView === 'calls'
    ? {
        overline: 'History',
        title: CALL_CAPTURE_REVIEW.navLabel,
        description: CALL_CAPTURE_REVIEW.pageSubtitle,
      }
    : {
        overline: 'Training Hub',
        title: 'Practice history',
        description: 'Scores, transcripts, and coaching for every voice session you’ve logged.',
      };

  if (activeView === 'calls') {
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-24">
        <div className="sn-dashboard-readable w-full space-y-6">
          <header className="space-y-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                  {historyHeader.overline}
                </p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {historyHeader.title}
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  {historyHeader.description}
                </p>
              </div>
              <div className="flex shrink-0 items-start justify-end pt-0.5">
                <CallCaptureIntegrationsHeaderAction />
              </div>
            </div>
            <HatchHistoryTabBar active={activeView} onChange={switchView} />
          </header>

          <CallCoachingReviewsPanel embedded />
        </div>
      </HatchLearnDashboardShell>
    );
  }

  if (loading)
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-24">
        <HatchLearnHistorySkeleton />
      </HatchLearnDashboardShell>
    );

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-24">
      <div className="sn-dashboard-readable w-full space-y-6">
        {pageError && (
          <div className="rounded-lg border border-red-400/25 bg-red-500/5 px-4 py-3 text-[13px] leading-snug text-red-200">
            {pageError}
          </div>
        )}

        <header className="space-y-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                {historyHeader.overline}
              </p>
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                {historyHeader.title}
              </h1>
              <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                {historyHeader.description}
              </p>
              {activeView === 'practice' ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/home#rep-course-map"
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
                    href="/hatch/learn/leaderboard"
                    className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
                  >
                    Leaderboard
                  </Link>
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {activeView === 'practice' ? (
                <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t2)]">
                  {sessions.length} session{sessions.length !== 1 ? 's' : ''} saved
                </span>
              ) : null}
            </div>
          </div>
          <HatchHistoryTabBar active={activeView} onChange={switchView} />
        </header>

        {sessions.length > 0 ? (
        <section aria-label="Summary metrics">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            {historyKpi.map((item) => {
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
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                        {item.value}
                      </dd>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                          item.deltaClass,
                        )}
                      >
                        {item.change}
                      </span>
                    </div>
                  </div>
                  <div className="border-t border-[color:color-mix(in_oklab,white_10%,transparent)]">
                    <Link
                      href={item.href}
                      className="flex items-center justify-end px-5 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.04]"
                    >
                      {item.cta} →
                    </Link>
                  </div>
                </article>
              );
            })}
          </dl>
        </section>
        ) : null}

        {/* ── EMPTY STATE ── */}
        {sessions.length === 0 && !pageError ? (
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line2)]', 'px-8 py-20 text-center')}>
            <div className={cn('mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border bg-[color:var(--s3)]', LINE)}>
              <Sparkles className="h-5 w-5 text-[color:var(--t2)]" />
            </div>
            <h2 className="text-[16px] font-semibold text-[color:var(--t1)]">No practice history yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              Complete a voice exercise or start a practice call to see your sessions here.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/home#rep-course-map"
                className={cn(
                  'inline-flex items-center rounded-lg border bg-[color:var(--s2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]',
                  LINE,
                )}
              >
                Go to modules
              </Link>
              <Link
                href="/training"
                className="inline-flex items-center rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[color:var(--blue-h)]"
              >
                Start a practice call
              </Link>
            </div>
          </div>
        ) : sessions.length > 0 ? (
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line2)]', 'overflow-hidden')}>

            {/* ── TOOLBAR ── */}
            <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-4 sm:px-6">
              <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">All sessions</h2>
                  <p className="mt-1 max-w-xl text-[12px] leading-snug text-[color:var(--t2)]">
                    Filter by date, score band, or coaching readiness — then open transcript or debrief.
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
                    'h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-8 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)] transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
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
                    'h-10 cursor-pointer rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12.5px] text-[color:var(--t1)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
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
                    'h-10 min-w-[140px] cursor-pointer rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12.5px] text-[color:var(--t1)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25',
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
                    'inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
                    feedbackOnly
                      ? 'border-[color:var(--blue)]/35 bg-[color:var(--blue)]/12 text-[color:var(--blue)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  Feedback ready
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-10 items-center gap-1 rounded-[10px] px-2.5 text-[12px] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {/* Count */}
              <span className="shrink-0 whitespace-nowrap text-[12px] font-medium tabular-nums text-[color:var(--t2)]">
                {filtered.length} result{filtered.length !== 1 ? 's' : ''}
              </span>
              </div>
            </div>

            {/* ── TABLE ── (6 cols; actions min 248px so Coaching isn’t clipped) */}
            <div className="w-full overflow-x-auto">
              {/* Head */}
              <div
                className="grid min-w-[720px] items-center gap-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40"
                style={{ gridTemplateColumns: HISTORY_GRID_COLS }}
              >
                {/* # header — empty, just padding */}
                <div className="px-4 py-2.5" />
                <div className="px-3 py-2.5">
                  <SortBtn col="title" current={sortKey} dir={sortDir} onSort={handleSort}>Session</SortBtn>
                </div>
                <div className="px-3 py-2.5">
                  <SortBtn col="date" current={sortKey} dir={sortDir} onSort={handleSort}>Date</SortBtn>
                </div>
                <div className="px-3 py-2.5">
                  <SortBtn col="score" current={sortKey} dir={sortDir} onSort={handleSort}>Score</SortBtn>
                </div>
                <div className="px-3 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Duration</p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Actions</p>
                </div>
              </div>

              {/* Body */}
              {filtered.length === 0 ? (
                <div
                  className="flex flex-col items-center justify-center px-6 text-center"
                  style={{ minHeight: tableBodyMinPx }}
                >
                  <div className={cn('mb-3 flex h-10 w-10 items-center justify-center rounded-lg border bg-[color:var(--s3)]', LINE)}>
                    <Search className="h-4 w-4 text-[color:var(--t2)]" />
                  </div>
                  <p className="text-[14px] font-semibold text-[color:var(--t1)]">No results</p>
                  <p className="mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-[color:var(--t2)]">
                    Try adjusting your filters or clearing your search.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className={cn(
                      'mt-5 rounded-lg border bg-[color:var(--s2)] px-4 py-2 text-[12.5px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]',
                      LINE,
                    )}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${safePage}-${sortKey}-${sortDir}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.1 }}
                    className="flex flex-col [&>*:last-child]:border-b-0"
                    style={{ minHeight: tableBodyMinPx }}
                  >
                    {visible.map((session, rowIdx) => {
                      const globalRowNum = (safePage - 1) * pageSize + rowIdx + 1;
                      return (
                        <div
                          key={session.id}
                          className={cn(
                            'group grid min-w-[720px] items-center gap-0 border-b transition-colors hover:bg-[color:var(--s2)]/45',
                            LINE,
                          )}
                          style={{ gridTemplateColumns: HISTORY_GRID_COLS, minHeight: rowMinH }}
                        >
                          {/* Row number */}
                          <div className="flex items-center justify-center px-1">
                            <span className="text-[11px] tabular-nums text-[color:var(--t2)]/50">
                              {globalRowNum}
                            </span>
                          </div>

                          {/* Session name + snippet */}
                          <div className="min-w-0 px-3 py-3">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                                {session.title}
                              </p>
                              {!session.feedbackReady && (
                                <span className={cn('shrink-0 rounded border bg-[color:var(--s3)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[color:var(--t2)]', LINE)}>
                                  Processing
                                </span>
                              )}
                            </div>
                            {session.feedbackSnippet && (
                              <p className="mt-0.5 truncate text-[11.5px] text-[color:var(--t2)]">
                                {session.feedbackSnippet}
                              </p>
                            )}
                          </div>

                          {/* Date */}
                          <div className="px-3">
                            <p className="whitespace-nowrap text-[12.5px] tabular-nums text-[color:var(--t2)]">
                              {session.dateLabel}
                            </p>
                          </div>

                          {/* Score badge */}
                          <div className="px-3">
                            <span className={cn(
                              'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1',
                              scoreBadgeClass(session.score),
                            )}>
                              <span className="text-[13px] font-semibold tabular-nums leading-none">
                                {session.score ?? '—'}
                              </span>
                              <span className="text-[10px] font-medium leading-none opacity-70 whitespace-nowrap">
                                {scoreBadgeLabel(session.score)}
                              </span>
                            </span>
                          </div>

                          {/* Duration */}
                          <div className="px-3">
                            <div className="flex items-center gap-1.5 text-[12.5px] tabular-nums text-[color:var(--t2)]">
                              <Clock className="h-3 w-3 shrink-0 opacity-50" />
                              <span className="whitespace-nowrap">{session.durationLabel}</span>
                            </div>
                          </div>

                          {/* Actions — wide column + nowrap so Coaching never clips */}
                          <div className="flex min-w-0 items-center justify-end gap-2 px-3 py-3 sm:px-4">
                            <Link
                              href={session.transcriptHref}
                              className={cn(
                                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border bg-[color:var(--s2)] px-2.5 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] whitespace-nowrap sm:px-3',
                                LINE,
                              )}
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[color:var(--t2)]" />
                              Transcript
                            </Link>
                            <Link
                              href={session.feedbackHref}
                              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-[color:var(--blue-h)] whitespace-nowrap sm:px-3"
                            >
                              <Sparkles className="h-3.5 w-3.5 shrink-0" />
                              Coaching
                            </Link>
                          </div>
                        </div>
                      );
                    })}

                    {/* Padding rows */}
                    {visible.length < pageSize &&
                      Array.from({ length: pageSize - visible.length }, (_, i) => (
                        <div
                          key={`pad-${i}`}
                          className={cn('min-w-[720px] border-b', LINE)}
                          style={{ minHeight: rowMinH }}
                          aria-hidden
                        />
                      ))}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>

            {/* ── PAGINATION ── */}
            {filtered.length > 0 && (
              <div className="flex items-center justify-between border-t border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-3 sm:px-6">
                <p className="text-[12px] tabular-nums text-[color:var(--t2)]">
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
                        <span key={`ellipsis-${i}`} className="w-7 text-center text-[12px] text-[color:var(--t2)]">…</span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCurrentPage(p as number)}
                          className={cn(
                            'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-medium tabular-nums transition-colors',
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
    </HatchLearnDashboardShell>
  );
}

export default function HatchLearnHistoryPage() {
  return (
    <Suspense
      fallback={
        <HatchLearnDashboardShell innerClassName="!px-10 pb-24">
          <HatchLearnHistorySkeleton />
        </HatchLearnDashboardShell>
      }
    >
      <HatchLearnHistoryPageInner />
    </Suspense>
  );
}
