'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Clock,
  FileText,
  Search,
  Sparkles,
  BarChart2,
  Trophy,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HATCH_LEARN_LIST_PANEL_CLASS } from '@/components/hatch/hatchUiTokens';

/** Subtle row / section rules — `--line` (5% white) reads grey, not bright. */
const LINE = 'border-[color:var(--line)]';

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

function scoreColor(score: number | null) {
  if (score == null) return 'text-[color:var(--t2)]';
  if (score >= 80) return 'text-emerald-500';
  if (score >= 60) return 'text-[color:var(--blue)]';
  return 'text-red-400';
}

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

/* ── STAT CARD ── */
function StatCard({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1 border-l px-5 py-4 first:border-l-0', LINE)}>
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
        {label}
      </p>
      <p className={cn(
        'text-[22px] font-semibold tabular-nums leading-none tracking-tight',
        valueClass ?? 'text-[color:var(--t1)]',
      )}>
        {value}
      </p>
    </div>
  );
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
export default function HatchLearnHistoryPage() {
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
  }, []);

  const scored = sessions.filter((s) => s.score != null);
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, s) => sum + (s.score || 0), 0) / scored.length)
    : null;
  const bestScore = scored.length ? Math.max(...scored.map((s) => s.score || 0)) : null;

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

  if (loading)
    return (
      <HatchLearnDashboardShell innerClassName="pb-16">
        <HatchLearnHistorySkeleton />
      </HatchLearnDashboardShell>
    );

  return (
    <HatchLearnDashboardShell innerClassName="pb-16">
      <div className="w-full max-w-[min(100%,80rem)]">

        {pageError && (
          <div className="mb-4 rounded-lg border border-red-400/20 bg-red-400/6 px-4 py-3 text-[13px] text-red-400">
            {pageError}
          </div>
        )}

        {/* ── HEADER ── */}
        <header className="mb-8">
          <Link
            href="/hatch/learn"
            className="group mb-7 inline-flex items-center gap-2 text-[12.5px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            Back to learn
          </Link>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                Practice sessions
              </h1>
              <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                Scores, transcripts, and coaching across all your voice reps.
              </p>
            </div>

            {/* Stat strip */}
            <div className={cn('flex shrink-0 items-stretch rounded-xl border bg-[color:var(--s2)]', LINE)}>
              <StatCard label="Sessions" value={String(sessions.length)} />
              <StatCard
                label="Avg score"
                value={avgScore == null ? '—' : String(avgScore)}
                valueClass={
                  avgScore == null ? 'text-[color:var(--t2)]'
                  : avgScore >= 80 ? 'text-emerald-500'
                  : avgScore >= 60 ? 'text-[color:var(--blue)]'
                  : 'text-red-400'
                }
              />
              <StatCard
                label="Best"
                value={bestScore == null ? '—' : String(bestScore)}
                valueClass={bestScore != null ? 'text-emerald-500' : undefined}
              />
            </div>
          </div>
        </header>

        {/* ── EMPTY STATE ── */}
        {sessions.length === 0 && !pageError ? (
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line)]', 'px-8 py-20 text-center')}>
            <div className={cn('mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border bg-[color:var(--s3)]', LINE)}>
              <Sparkles className="h-5 w-5 text-[color:var(--t2)]" />
            </div>
            <h2 className="text-[16px] font-semibold text-[color:var(--t1)]">No practice history yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              Complete a voice exercise or start a practice call to see your sessions here.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/hatch/learn"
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
          <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, '!border-[color:var(--line)]')}>

            {/* ── TOOLBAR ── */}
            <div className={cn('flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center', LINE)}>
              {/* Search */}
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search sessions…"
                  className={cn(
                    'h-9 w-full rounded-lg border bg-[color:var(--s2)] pl-9 pr-8 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)] transition-colors focus:border-[color:var(--bb)]',
                    LINE,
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
                    'h-9 cursor-pointer rounded-lg border bg-[color:var(--s2)] px-3 text-[12.5px] text-[color:var(--t1)] outline-none transition-colors focus:border-[color:var(--bb)]',
                    LINE,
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
                    'h-9 cursor-pointer rounded-lg border bg-[color:var(--s2)] px-3 text-[12.5px] text-[color:var(--t1)] outline-none transition-colors focus:border-[color:var(--bb)]',
                    LINE,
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
                    'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap',
                    feedbackOnly
                      ? 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/8 text-[color:var(--blue)]'
                      : cn('bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]', LINE),
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  Feedback ready
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[12px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {/* Count */}
              <span className="shrink-0 whitespace-nowrap text-[12px] tabular-nums text-[color:var(--t2)]">
                {filtered.length} result{filtered.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* ── TABLE ── (6 cols; actions min 248px so Coaching isn’t clipped) */}
            <div className="w-full overflow-x-auto">
              {/* Head */}
              <div
                className={cn(
                  'grid min-w-[720px] items-center gap-0 border-b bg-[color:var(--s2)]/35',
                  LINE,
                )}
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
              <div className={cn('flex items-center justify-between border-t px-4 py-3', LINE)}>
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
