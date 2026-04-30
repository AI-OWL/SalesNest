'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, FileQuestion, Mic, Phone, XCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  getProgress,
  getModule,
  type ModuleSummary,
  type ModuleDetail,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { LB_PRIMARY_CTA_SHADOW } from '@/lib/hatchLearnDashboardChrome';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
  });
}

function scoreLabel(score: number): string {
  if (score >= 80) return 'Great';
  if (score >= 60) return 'OK';
  return 'Needs work';
}

function scoreClasses(score: number | null | undefined): { text: string; bg: string; dot: string } {
  if (score == null) return {
    text: 'text-muted-foreground',
    bg: 'bg-muted/40',
    dot: 'bg-muted-foreground/30',
  };
  if (score >= 80) return {
    text: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    dot: 'bg-emerald-500',
  };
  if (score >= 60) return {
    text: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    dot: 'bg-amber-500',
  };
  return {
    text: 'text-red-600 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-950/40',
    dot: 'bg-red-500',
  };
}

// ─── Score chip ───────────────────────────────────────────────────────────────

function ScoreChip({
  score,
  passed,
  attempts,
  label,
  loading,
  notApplicable,
}: {
  score: number | null | undefined;
  passed: boolean | null | undefined;
  attempts?: number;
  label: string;
  loading?: boolean;
  notApplicable?: boolean;
}) {
  if (notApplicable) return null;

  if (loading) {
    return (
      <div className="flex items-center gap-2">
        <div className="h-4 w-16 animate-pulse rounded bg-muted/50" />
      </div>
    );
  }

  const cls = scoreClasses(score);
  const hasScore = score != null;

  return (
    <div className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5', cls.bg)}>
      <span className={cn('text-xs font-medium', cls.text)}>{label}</span>
      <div className="h-3 w-px bg-border/60" />
      {hasScore ? (
        <>
          <span className={cn('text-sm font-bold tabular-nums', cls.text)}>
            {Math.round(score)}
          </span>
          <span className={cn('text-xs', cls.text, 'opacity-60')}>/100</span>
          {passed != null && (
            passed
              ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              : <XCircle className="h-3.5 w-3.5 text-red-500" />
          )}
          {attempts != null && attempts > 1 && (
            <span className="text-[10px] text-muted-foreground">{attempts}×</span>
          )}
        </>
      ) : (
        <span className={cn('text-xs', cls.text)}>—</span>
      )}
    </div>
  );
}

// ─── Room row ─────────────────────────────────────────────────────────────────

function RoomRow({
  summary,
  detail,
  index,
  loading,
}: {
  summary: ModuleSummary;
  detail: ModuleDetail | null;
  index: number;
  loading: boolean;
}) {
  const isDone = summary.progress_status === 'completed';
  const isStarted = summary.blocks_completed > 0;
  const pct =
    summary.blocks_total > 0
      ? Math.round((summary.blocks_completed / summary.blocks_total) * 100)
      : 0;

  const quizScore = detail?.assessment_quiz_score ?? summary.assessment_quiz_score;
  const voiceScore = detail?.milestone_call_score;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="group rounded-xl border border-border/50 bg-card transition-colors hover:border-border"
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        {/* Index circle */}
        <div
          className={cn(
            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
            isDone
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
              : isStarted
                ? 'bg-[color:var(--sn-dash-brand-subtle)] text-[color:var(--sn-dash-text-brand)]'
                : 'bg-muted text-muted-foreground',
          )}
        >
          {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
        </div>

        <div className="min-w-0 flex-1">
          {/* Title + meta */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-sm font-semibold text-foreground">{summary.title}</h3>
            <div className="flex items-center gap-2">
              {summary.last_touched_at && (
                <span className="text-xs text-muted-foreground">{fmtDate(summary.last_touched_at)}</span>
              )}
              {detail && detail.time_spent_seconds > 0 && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {fmtTime(detail.time_spent_seconds)}
                </span>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1">
              <ProgressBar
                value={pct}
                height={3}
                color={isDone ? '#10b981' : 'var(--sn-dash-brand)'}
                squareTrack
                animated={false}
              />
            </div>
            <span className="w-7 text-right text-[11px] tabular-nums text-muted-foreground">{pct}%</span>
          </div>

          {/* Scores — always shown */}
          <div className="mt-2.5 flex flex-wrap gap-2">
            {/* Quiz score */}
            <ScoreChip
              label="Quiz"
              score={quizScore}
              passed={detail?.assessment_quiz_passed}
              attempts={detail?.assessment_quiz_attempts}
              loading={loading}
              notApplicable={!summary.has_assessment_quiz}
            />
            {/* Voice score */}
            <ScoreChip
              label="Voice"
              score={voiceScore}
              passed={detail?.milestone_call_passed}
              attempts={detail?.milestone_call_attempts}
              loading={loading}
              notApplicable={!summary.has_milestone_call}
            />
            {/* If neither, show not started */}
            {!summary.has_assessment_quiz && !summary.has_milestone_call && !isStarted && (
              <span className="text-xs text-muted-foreground">Not started yet</span>
            )}
          </div>
        </div>

        {/* Open link */}
        <Link
          href={`/hatch/learn/modules/${summary.id}`}
          className="mt-0.5 shrink-0 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Open
        </Link>
      </div>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HatchLearnHistoryPage() {
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [details, setDetails] = useState<Record<string, ModuleDetail>>({});
  const [loadingDetails, setLoadingDetails] = useState<Record<string, boolean>>({});
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPageLoading(true);
      const res = await getProgress();
      if (cancelled) return;

      if (res.data) {
        setOverview(res.data);
        const modules = res.data.modules ?? [];
        const loadingMap: Record<string, boolean> = {};
        modules.forEach((m) => { loadingMap[m.id] = true; });
        setLoadingDetails(loadingMap);

        await Promise.all(
          modules.map(async (m) => {
            const detailRes = await getModule(m.id);
            if (cancelled) return;
            if (detailRes.data) {
              setDetails((prev) => ({ ...prev, [m.id]: detailRes.data! }));
            }
            setLoadingDetails((prev) => ({ ...prev, [m.id]: false }));
          }),
        );
      } else if (res.error) {
        setError(res.error);
      }
      setPageLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const sortedModules = useMemo(() => {
    if (!overview?.modules?.length) return [];
    return [...overview.modules].sort((a, b) => a.order_index - b.order_index);
  }, [overview]);

  if (pageLoading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnHistorySkeleton />
      </HatchLearnDashboardShell>
    );
  }

  if (error) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </HatchLearnDashboardShell>
    );
  }

  if (!overview || overview.total_modules === 0) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <p className="text-lg font-semibold text-foreground">No history yet</p>
          <p className="text-sm text-muted-foreground">Complete a room to see your scores here.</p>
          <Button asChild className={cn('mt-2 rounded-xl', LB_PRIMARY_CTA_SHADOW)}>
            <Link href="/hatch/learn">Start learning</Link>
          </Button>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  const coursePct = Math.round(overview.progress_percent);

  // Aggregate scores
  const quizScores = sortedModules
    .map((m) => details[m.id]?.assessment_quiz_score ?? m.assessment_quiz_score)
    .filter((s): s is number => s != null);
  const avgQuiz = quizScores.length
    ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
    : null;

  const voiceScores = sortedModules
    .map((m) => details[m.id]?.milestone_call_score)
    .filter((s): s is number => s != null);
  const avgVoice = voiceScores.length
    ? Math.round(voiceScores.reduce((a, b) => a + b, 0) / voiceScores.length)
    : null;

  const quizCls = scoreClasses(avgQuiz);
  const voiceCls = scoreClasses(avgVoice);

  return (
    <HatchLearnDashboardShell>
      <div className="mx-auto w-full max-w-2xl pb-20">

        {/* Back link */}
        <Link
          href="/hatch/learn"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Learning home
        </Link>

        {/* Page title */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">History & scores</h1>
          <p className="mt-1 text-sm text-muted-foreground">{overview.course_title}</p>
        </div>

        {/* ── Summary strip ── */}
        <div className="mb-8 grid grid-cols-3 gap-3">
          {/* Overall progress */}
          <div className="flex flex-col gap-1 rounded-2xl border border-border/50 bg-card p-4">
            <span className="text-xs text-muted-foreground">Progress</span>
            <span className="text-2xl font-bold tabular-nums text-foreground">{coursePct}%</span>
            <span className="text-xs text-muted-foreground">
              {overview.completed_modules}/{overview.total_modules} rooms
            </span>
          </div>

          {/* Avg quiz */}
          <div className={cn('flex flex-col gap-1 rounded-2xl border border-transparent p-4', avgQuiz != null ? quizCls.bg : 'bg-muted/30')}>
            <span className={cn('flex items-center gap-1 text-xs', avgQuiz != null ? quizCls.text : 'text-muted-foreground')}>
              <FileQuestion className="h-3 w-3" /> Quiz avg
            </span>
            <span className={cn('text-2xl font-bold tabular-nums', avgQuiz != null ? quizCls.text : 'text-muted-foreground')}>
              {avgQuiz != null ? avgQuiz : '—'}
            </span>
            {avgQuiz != null && (
              <span className={cn('text-xs', quizCls.text, 'opacity-70')}>{scoreLabel(avgQuiz)}</span>
            )}
          </div>

          {/* Avg voice */}
          <div className={cn('flex flex-col gap-1 rounded-2xl border border-transparent p-4', avgVoice != null ? voiceCls.bg : 'bg-muted/30')}>
            <span className={cn('flex items-center gap-1 text-xs', avgVoice != null ? voiceCls.text : 'text-muted-foreground')}>
              <Phone className="h-3 w-3" /> Voice avg
            </span>
            <span className={cn('text-2xl font-bold tabular-nums', avgVoice != null ? voiceCls.text : 'text-muted-foreground')}>
              {avgVoice != null ? avgVoice : '—'}
            </span>
            {avgVoice != null && (
              <span className={cn('text-xs', voiceCls.text, 'opacity-70')}>{scoreLabel(avgVoice)}</span>
            )}
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="mb-8">
          <ProgressBar
            value={Math.min(100, Math.max(0, coursePct))}
            height={6}
            color="var(--sn-dash-brand)"
            squareTrack
          />
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>{overview.completed_modules} rooms complete</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {fmtTime(overview.total_time_spent_seconds)} total
            </span>
          </div>
        </div>

        {/* ── Rooms list ── */}
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Rooms
          </span>
          <span className="text-xs text-muted-foreground">{sortedModules.length} total</span>
        </div>

        <div className="flex flex-col gap-2">
          {sortedModules.map((m, i) => (
            <RoomRow
              key={m.id}
              summary={m}
              detail={details[m.id] ?? null}
              index={i}
              loading={loadingDetails[m.id] ?? false}
            />
          ))}
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}