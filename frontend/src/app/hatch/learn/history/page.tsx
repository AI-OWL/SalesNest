'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Clock, MessageSquareQuote, Play, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';

const BRAND_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BLUE = 'var(--sn-dash-brand)';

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

function scoreTone(score: number | null): string {
  if (score == null) return 'text-muted-foreground';
  if (score >= 80) return 'text-emerald-400';
  if (score >= 60) return 'text-blue-400';
  return 'text-red-400';
}

function scoreBadge(score: number | null): string {
  if (score == null) return 'Pending';
  if (score >= 80) return 'Strong';
  if (score >= 60) return 'On Track';
  return 'Needs Work';
}

function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '--';
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}m ${sec}s`;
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
    dateLabel: dt && !Number.isNaN(dt.getTime()) ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '--',
    dateMs: dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : null,
    durationLabel: formatDuration(typeof row.duration_seconds === 'number' ? row.duration_seconds : undefined),
    score,
    transcriptHref: `/training/${id}/transcript`,
    feedbackHref: `/history/${id}`,
    feedbackReady: analysisStatus === 'completed' || score != null,
    feedbackSnippet:
      (typeof row.ai_headline === 'string' && row.ai_headline) ||
      (typeof row.summary === 'string' && row.summary) ||
      '',
  };
}

export default function HatchLearnHistoryPage() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scoreBand, setScoreBand] = useState<'all' | 'strong' | 'mid' | 'low' | 'unscored'>('all');
  const [dateRange, setDateRange] = useState<'all' | '7d' | '30d'>('all');
  const [feedbackOnly, setFeedbackOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(10);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setPageError(null);
      const res = await authFetch<unknown>('/api/training/sessions?limit=50');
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
  const avgScore = scored.length ? Math.round(scored.reduce((sum, s) => sum + (s.score || 0), 0) / scored.length) : null;
  const bestScore = scored.length ? Math.max(...scored.map((s) => s.score || 0)) : null;

  const filteredSessions = useMemo(() => {
    const now = Date.now();
    const q = query.trim().toLowerCase();
    return sessions.filter((session) => {
      if (q && !session.title.toLowerCase().includes(q) && !session.feedbackSnippet.toLowerCase().includes(q)) {
        return false;
      }
      if (feedbackOnly && !session.feedbackReady) {
        return false;
      }
      if (scoreBand === 'strong' && (session.score == null || session.score < 80)) {
        return false;
      }
      if (scoreBand === 'mid' && (session.score == null || session.score < 60 || session.score > 79)) {
        return false;
      }
      if (scoreBand === 'low' && (session.score == null || session.score >= 60)) {
        return false;
      }
      if (scoreBand === 'unscored' && session.score != null) {
        return false;
      }
      if (dateRange !== 'all') {
        if (!session.dateMs) return false;
        const rangeMs = dateRange === '7d' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
        if (now - session.dateMs > rangeMs) return false;
      }
      return true;
    });
  }, [dateRange, feedbackOnly, query, scoreBand, sessions]);

  const visibleSessions = filteredSessions.slice(0, visibleCount);
  const canLoadMore = visibleCount < filteredSessions.length;

  if (loading) return <HatchLearnDashboardShell><HatchLearnHistorySkeleton /></HatchLearnDashboardShell>;

  return (
    <HatchLearnDashboardShell>
      <div className="mx-auto w-full max-w-[min(100%,92rem)] px-4 py-8 pb-24 sm:px-5 md:px-6 lg:px-8">
        {pageError && (
          <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {pageError}
          </div>
        )}

        <Link href="/hatch/learn" className="group mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted group-hover:bg-accent"><ArrowLeft className="h-3.5 w-3.5" /></div>
          Back to Hub
        </Link>

        <div className="mb-8 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6">
          <div className="mb-4 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ borderColor: BRAND_BORDER, color: BRAND_TEXT, backgroundColor: BRAND_SUBTLE }}>
            History & Scores
          </div>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">Call Review Hub</h1>
              <p className="mt-2 text-muted-foreground">
                Review every voice session with score, transcript, and coaching feedback.
              </p>
            </div>

            <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
              {[
                { label: 'Sessions', value: String(sessions.length) },
                { label: 'Avg Score', value: avgScore == null ? '--' : `${avgScore}` },
                { label: 'Best', value: bestScore == null ? '--' : `${bestScore}` },
              ].map((stat) => (
                <div key={stat.label} className="border-r border-[color:var(--line)] px-4 py-3 text-center last:border-r-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 text-lg font-bold text-foreground">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
          <div className="flex items-center justify-between border-b border-[color:var(--line)] px-6 py-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Call Reviews</span>
            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{filteredSessions.length} Filtered</span>
          </div>
          <div className="border-b border-[color:var(--line)] px-4 py-3">
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(10);
                  }}
                  placeholder="Search by module, persona, or feedback text"
                  className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] pl-8 pr-3 text-xs text-foreground outline-none ring-0 placeholder:text-muted-foreground/80 focus:border-primary/50"
                />
              </div>
              <select
                value={dateRange}
                onChange={(e) => {
                  setDateRange(e.target.value as 'all' | '7d' | '30d');
                  setVisibleCount(10);
                }}
                className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-xs text-foreground outline-none focus:border-primary/50"
              >
                <option value="all">All dates</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
              </select>
              <select
                value={scoreBand}
                onChange={(e) => {
                  setScoreBand(e.target.value as 'all' | 'strong' | 'mid' | 'low' | 'unscored');
                  setVisibleCount(10);
                }}
                className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-xs text-foreground outline-none focus:border-primary/50"
              >
                <option value="all">All scores</option>
                <option value="strong">80+ Strong</option>
                <option value="mid">60-79 On Track</option>
                <option value="low">&lt;60 Needs Work</option>
                <option value="unscored">Unscored</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setFeedbackOnly((v) => !v);
                  setVisibleCount(10);
                }}
                className={cn(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors',
                  feedbackOnly
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-muted-foreground hover:text-foreground',
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Feedback ready
              </button>
            </div>
          </div>
          <div className="divide-y divide-border/40">
            {filteredSessions.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-muted-foreground">
                No sessions match these filters. Try widening date range or score band.
              </div>
            ) : (
              visibleSessions.map((session, idx) => (
                <motion.div
                  key={session.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.02 }}
                  className="px-6 py-4"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-3">
                        <h3 className="truncate text-base font-semibold text-foreground">{session.title}</h3>
                        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', session.feedbackReady ? 'bg-emerald-500/10 text-emerald-400' : 'bg-muted text-muted-foreground')}>
                          {session.feedbackReady ? 'Feedback ready' : 'Processing'}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center gap-4 text-xs text-muted-foreground">
                        <span>{session.dateLabel}</span>
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{session.durationLabel}</span>
                      </div>
                      <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                        <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p className="line-clamp-1">
                          {session.feedbackSnippet || 'Open session details to review transcript and coaching notes.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="min-w-[68px] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-center">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</p>
                        <p className={cn('text-lg font-bold', scoreTone(session.score))}>
                          {session.score == null ? '--' : session.score}
                        </p>
                        <p className="text-[10px] text-muted-foreground">{scoreBadge(session.score)}</p>
                      </div>
                      <Link
                        href={session.transcriptHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/30"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Replay
                      </Link>
                      <Link
                        href={session.feedbackHref}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                        style={{ backgroundColor: BRAND_BLUE }}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Feedback
                      </Link>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
          {canLoadMore && (
            <div className="border-t border-[color:var(--line)] px-6 py-3">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 10)}
                className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/30"
              >
                Load more sessions
              </button>
            </div>
          )}
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}