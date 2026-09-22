'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  MessageSquare,
  Mic,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { PRACTICE_AGAIN_WITH_HATCH } from '@/lib/copy/humanize';
import type { TranscriptLine } from './SessionTranscriptView';
import { TranscriptMessagePanel } from './TranscriptMessagePanel';
import { CoachingMetricDetailDrawer } from './CoachingMetricDetailDrawer';
import {
  buildCoachingMetricDetail,
  type CoachingMetricKey,
  type ObjectionDetailRow,
} from '@/features/training/coachingMetricDetail';

export type ScoreBreakdown = {
  tonality: number;
  pacing: number;
  objection_handling: number;
  talk_listen_ratio: number;
  overall: number;
};

export type SessionCoachingData = {
  status: 'ready' | 'pending';
  scores?: ScoreBreakdown;
  strengths?: string[];
  improvements?: string[];
  next_steps?: string[];
  metrics?: Record<string, unknown>;
  objections?: {
    total_raised: number;
    total_overcome: number;
    details: ObjectionDetailRow[];
  };
};

type SessionReviewViewProps = {
  backHref?: string;
  backLabel?: string;
  fullAnalysisHref?: string;
  messages: TranscriptLine[];
  durationSeconds?: number;
  isLoading?: boolean;
  transcriptLoadError?: string | null;
  coaching: SessionCoachingData | null;
  onPracticeAgain?: () => void;
  practiceAgainBusy?: boolean;
  /** When false, practice button stays disabled until a target scenario URL is ready. */
  practiceAgainReady?: boolean;
};

const METRICS: { key: keyof ScoreBreakdown; label: string; icon: typeof MessageSquare }[] = [
  { key: 'tonality', label: 'Tonality', icon: MessageSquare },
  { key: 'pacing', label: 'Pacing', icon: TrendingUp },
  { key: 'objection_handling', label: 'Objections', icon: Target },
  { key: 'talk_listen_ratio', label: 'Talk / listen', icon: Trophy },
];

function scoreTone(score: number): string {
  if (score >= 85) return 'text-emerald-400';
  if (score >= 70) return 'text-[color:var(--blue)]';
  if (score >= 55) return 'text-amber-400';
  return 'text-red-400';
}

function scoreBarColor(score: number): string {
  if (score >= 85) return '#4ade80';
  if (score >= 70) return 'var(--blue)';
  if (score >= 55) return '#fbbf24';
  return '#f87171';
}

function MetricRow({
  label,
  score,
  icon: Icon,
  onSelect,
  selected,
}: {
  label: string;
  score: number;
  icon: typeof MessageSquare;
  onSelect?: () => void;
  selected?: boolean;
}) {
  const interactive = Boolean(onSelect);
  const inner = (
    <>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-medium text-[color:var(--t1)]">
          <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
          {label}
        </span>
        <span className={cn('text-[13px] font-bold tabular-nums', scoreTone(score))}>{score}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s2)]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: scoreBarColor(score) }}
        />
      </div>
    </>
  );

  if (!interactive) {
    return <div>{inner}</div>;
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-lg px-2 py-2 text-left transition-colors',
        'hover:bg-[color:var(--s2)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)]',
        selected && 'bg-[color:var(--blue)]/10 ring-1 ring-[color:var(--bb)]',
      )}
      aria-pressed={selected}
      aria-label={`${label}, score ${score}. Open detail panel`}
    >
      {inner}
    </button>
  );
}

function CoachingPendingState() {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-[color:var(--bb)] bg-[color:var(--blue)]/10 text-[color:var(--blue)]">
        <Sparkles className="size-7" strokeWidth={1.75} aria-hidden />
      </div>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
        Coaching is still processing
      </h2>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
        AI analysis usually lands within a minute after hang up. Keep this page open; scores
        will appear here automatically. You can read the conversation below while you wait.
      </p>
    </div>
  );
}

function CoachingEmptyState() {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]">
        <Target className="size-7" strokeWidth={1.75} aria-hidden />
      </div>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
        No coaching scores yet
      </h2>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
        This session doesn&apos;t have scored feedback. Short calls or incomplete sessions may skip analysis — try another
        practice run when you&apos;re ready.
      </p>
    </div>
  );
}

function InsightList({
  title,
  items,
  variant,
}: {
  title: string;
  items: string[];
  variant: 'strength' | 'growth';
}) {
  if (!items.length) return null;
  const isStrength = variant === 'strength';
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-4')}>
      <h3
        className={cn(
          'mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em]',
          isStrength ? 'text-emerald-400' : 'text-amber-400',
        )}
      >
        {isStrength ? <Trophy className="size-3.5" /> : <ArrowRight className="size-3.5" />}
        {title}
      </h3>
      <ul className="space-y-2.5">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[color:var(--t1)]">
            {isStrength ? (
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
            ) : (
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden />
            )}
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function formatDuration(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function CoachingSection({
  isLoading,
  pending,
  ready,
  coaching,
  overall,
  onPracticeAgain,
  practiceAgainBusy = false,
  practiceAgainReady = true,
}: {
  isLoading: boolean;
  pending: boolean;
  ready: boolean;
  coaching: SessionCoachingData;
  overall: number;
  onPracticeAgain?: () => void;
  practiceAgainBusy?: boolean;
  practiceAgainReady?: boolean;
}) {
  const practiceDisabled = practiceAgainBusy || (Boolean(onPracticeAgain) && ready && !practiceAgainReady);
  const [selectedMetric, setSelectedMetric] = useState<CoachingMetricKey | null>(null);

  const metricDetail = useMemo(() => {
    if (!selectedMetric || !coaching.scores) return null;
    return buildCoachingMetricDetail({
      metric: selectedMetric,
      scores: coaching.scores,
      strengths: coaching.strengths ?? [],
      improvements: coaching.improvements ?? [],
      metrics: coaching.metrics,
      objections: coaching.objections,
    });
  }, [selectedMetric, coaching]);

  if (isLoading) {
    return (
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'space-y-4 px-5 py-6')}>
        <div className="h-24 animate-pulse rounded-xl bg-[color:var(--s2)]" />
        <div className="h-4 animate-pulse rounded bg-[color:var(--s2)]" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-[color:var(--s2)]" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-[color:var(--s2)]" />
      </div>
    );
  }
  if (pending) {
    return (
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'min-h-[220px]')}>
        <CoachingPendingState />
      </div>
    );
  }
  if (!ready) {
    return (
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'min-h-[220px]')}>
        <CoachingEmptyState />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <CoachingMetricDetailDrawer
        open={selectedMetric != null}
        onClose={() => setSelectedMetric(null)}
        detail={metricDetail}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <article className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col justify-center px-5 py-6 text-center sm:py-8')}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            Overall score
          </p>
          <p
            className={cn(
              'mt-2 text-[clamp(2.5rem,6vw,3.25rem)] font-bold tabular-nums leading-none',
              scoreTone(overall),
            )}
          >
            {overall}
          </p>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">out of 100</p>
        </article>

        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'space-y-4 px-4 py-4')}>
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Performance breakdown
            </h3>
            <p className="mt-1 text-[11px] text-[color:var(--t3)]">
              Tap a dimension to see why you got that score.
            </p>
          </div>
          {METRICS.filter((m) => m.key !== 'overall').map((m) => (
            <MetricRow
              key={m.key}
              label={m.label}
              score={coaching.scores![m.key]}
              icon={m.icon}
              onSelect={() => setSelectedMetric(m.key as CoachingMetricKey)}
              selected={selectedMetric === m.key}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <InsightList title="Strengths" items={coaching.strengths ?? []} variant="strength" />
        <InsightList title="Areas to improve" items={coaching.improvements ?? []} variant="growth" />
      </div>

      {(coaching.improvements?.length ?? 0) > 0 || (coaching.next_steps?.length ?? 0) > 0 ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-4')}>
          <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            <Mic className="size-3.5" aria-hidden />
            {PRACTICE_AGAIN_WITH_HATCH}
          </h3>
          <p className="mb-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
            Run another live session and focus on these areas from your feedback, not pen and paper drills.
          </p>
          {(coaching.improvements?.length ?? 0) > 0 ? (
            <ul className="mb-4 space-y-2">
              {coaching.improvements!.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[color:var(--t1)]"
                >
                  <Target className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
          {(coaching.next_steps?.length ?? 0) > 0 ? (
            <ul className="mb-4 space-y-2 border-t border-[color:var(--line2)] pt-3">
              {coaching.next_steps!.map((step, idx) => (
                <li
                  key={idx}
                  className="text-[13px] leading-relaxed text-[color:var(--t2)] before:mr-2 before:font-bold before:text-[color:var(--blue)] before:content-['→']"
                >
                  {step}
                </li>
              ))}
            </ul>
          ) : null}
          {onPracticeAgain ? (
            <Button
              type="button"
              onClick={onPracticeAgain}
              disabled={practiceDisabled}
              className="h-10 w-full rounded-lg bg-[color:var(--blue)] text-[13px] font-semibold text-white hover:bg-[color:var(--blue-h)] sm:w-auto sm:px-6 disabled:opacity-50"
            >
              <Mic className="mr-2 size-4" aria-hidden />
              {practiceAgainBusy ? 'Opening scenario…' : PRACTICE_AGAIN_WITH_HATCH}
            </Button>
          ) : null}
        </div>
      ) : onPracticeAgain ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-4')}>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            {PRACTICE_AGAIN_WITH_HATCH}
          </h3>
          <p className="mb-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
            Run another live session on a scenario matched to your areas to improve.
          </p>
          <Button
            type="button"
            onClick={onPracticeAgain}
            disabled={practiceDisabled}
            className="h-10 w-full rounded-lg bg-[color:var(--blue)] text-[13px] font-semibold text-white hover:bg-[color:var(--blue-h)] sm:w-auto sm:px-6 disabled:opacity-50"
          >
            <Mic className="mr-2 size-4" aria-hidden />
            {practiceAgainBusy ? 'Opening scenario…' : PRACTICE_AGAIN_WITH_HATCH}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function SessionReviewView({
  backHref = '/hatch/learn/history',
  backLabel = 'Back to practice history',
  fullAnalysisHref,
  messages,
  durationSeconds = 0,
  isLoading = false,
  transcriptLoadError = null,
  coaching,
  onPracticeAgain,
  practiceAgainBusy = false,
  practiceAgainReady = true,
}: SessionReviewViewProps) {
  const ready = coaching?.status === 'ready' && Boolean(coaching.scores);
  // Transcript often lands before scores. Treat missing coaching as still processing
  // so users are not told to start another call while analysis is racing hang-up.
  const pending =
    !ready && (isLoading || coaching == null || coaching.status === 'pending' || messages.length > 0);
  const overall = ready ? coaching.scores!.overall : null;

  return (
    <div className="sn-dashboard-readable w-full space-y-8">
      <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-4">
          <Link
            href={backHref}
            className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            {backLabel}
          </Link>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Practice history
            </p>
            <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Session coaching
            </h1>
            <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
              Scores, strengths, and growth areas from your practice call, plus the full conversation below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {durationSeconds > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
                <Clock3 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                {formatDuration(durationSeconds)} on call
              </span>
            ) : null}
            <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
              {messages.length} message{messages.length !== 1 ? 's' : ''}
            </span>
            {overall != null ? (
              <span
                className={cn(
                  'inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-bold tabular-nums',
                  scoreTone(overall),
                )}
              >
                {overall}% overall
              </span>
            ) : pending ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--bb)] bg-[color:var(--blue)]/10 px-3 py-1 text-[11px] font-semibold text-[color:var(--blue)]">
                <Sparkles className="size-3 w-3 animate-pulse" aria-hidden />
                Analysing…
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex h-9 items-center rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            All sessions
          </Link>
          {fullAnalysisHref ? (
            <Link
              href={fullAnalysisHref}
              className="inline-flex h-9 items-center rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            >
              Full analysis
            </Link>
          ) : null}
          {onPracticeAgain ? (
            <Button
              type="button"
              onClick={onPracticeAgain}
              disabled={practiceAgainBusy || (ready && !practiceAgainReady)}
              className="h-9 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white hover:bg-[color:var(--blue-h)] disabled:opacity-50"
            >
              {practiceAgainBusy ? 'Opening…' : PRACTICE_AGAIN_WITH_HATCH}
            </Button>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="coaching-feedback-heading" className="space-y-4">
        <h2
          id="coaching-feedback-heading"
          className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]"
        >
          Coaching feedback
        </h2>
        <CoachingSection
          isLoading={isLoading}
          pending={pending}
          ready={Boolean(ready)}
          coaching={coaching ?? { status: 'pending' }}
          overall={overall ?? 0}
          onPracticeAgain={onPracticeAgain}
          practiceAgainBusy={practiceAgainBusy}
          practiceAgainReady={practiceAgainReady}
        />
      </section>

      <section id="conversation" aria-labelledby="conversation-heading" className="space-y-3 scroll-mt-6">
        <h2
          id="conversation-heading"
          className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]"
        >
          Conversation
        </h2>
        <TranscriptMessagePanel
          messages={messages}
          isLoading={isLoading}
          loadError={transcriptLoadError}
          coachingReady={ready}
          heightClass="h-[min(520px,calc(100dvh-12rem))]"
        />
      </section>
    </div>
  );
}
