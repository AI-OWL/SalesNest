'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bot, ChevronDown, ChevronUp, Download, Sparkles, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import {
  CORE_METRICS,
  InsightList,
  MetricRow,
  OverallScoreCard,
} from './practiceAnalysisShared';
import type { TranscriptLine } from './SessionTranscriptView';
import { TranscriptThread } from './TranscriptMessagePanel';

export function AnalysisPageHeader({
  backLabel,
  onBack,
  eyebrow,
  title,
  subtitle,
  chips,
  onDownloadTranscript,
  canDownload,
  onRerunAnalysis,
  canRerun,
  isGenerating,
}: {
  backLabel: string;
  onBack: () => void;
  eyebrow: string;
  title: string;
  subtitle: ReactNode;
  chips?: ReactNode;
  onDownloadTranscript?: () => void;
  canDownload?: boolean;
  onRerunAnalysis?: () => void;
  canRerun?: boolean;
  isGenerating?: boolean;
}) {
  return (
    <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
        >
          <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
          {backLabel}
        </button>
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">{eyebrow}</p>
          <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
            {title}
          </h1>
          <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        </div>
        {chips ? <div className="flex flex-wrap items-center gap-2">{chips}</div> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {canDownload && onDownloadTranscript ? (
          <Button
            type="button"
            variant="outline"
            onClick={onDownloadTranscript}
            className="h-9 gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[13px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)] dark:border-transparent dark:bg-[color:var(--s2)] dark:hover:bg-[color:var(--s3)]"
          >
            <Download className="size-4 text-[color:var(--t2)]" aria-hidden />
            Download
          </Button>
        ) : null}
        {canRerun && onRerunAnalysis ? (
          <Button
            type="button"
            variant="outline"
            disabled={isGenerating}
            onClick={onRerunAnalysis}
            className="h-9 gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[13px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)] disabled:opacity-45 dark:border-transparent dark:bg-[color:var(--s2)] dark:hover:bg-[color:var(--s3)]"
          >
            <Sparkles className="size-4 text-[color:var(--blue)]" aria-hidden />
            Re-run analysis
          </Button>
        ) : null}
      </div>
    </header>
  );
}

export function AnalysisStatusBanner({
  variant,
  message,
  onRetry,
}: {
  variant: 'loading' | 'error';
  message: string;
  onRetry?: () => void;
}) {
  if (variant === 'loading') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-4 py-3">
        <div className="size-5 shrink-0 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
        <span className="text-[13px] font-medium text-[color:var(--t2)]">{message}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-red-500/25 bg-red-500/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-[13px] font-medium text-red-200">{message}</span>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="shrink-0 rounded-lg border-red-500/35 text-red-200 hover:bg-red-500/10"
        >
          Retry
        </Button>
      ) : null}
    </div>
  );
}

type Scores = {
  tonality: number;
  pacing: number;
  objection_handling: number;
  talk_listen_ratio: number;
  overall: number;
};

export function AnalysisScoreSummary({
  scores,
  overall,
  tierLabel,
  tierColor,
  xpAwarded,
  advancedDetail,
}: {
  scores: Scores;
  overall: number;
  tierLabel: string;
  tierColor: string;
  xpAwarded?: number;
  advancedDetail?: ReactNode;
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <section aria-labelledby="scores-heading" className="space-y-4">
      <h2 id="scores-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Your scores
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <OverallScoreCard overall={overall} tierLabel={tierLabel} tierColor={tierColor} xpAwarded={xpAwarded} />
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'space-y-4 px-4 py-4')}>
          {CORE_METRICS.map((m) => (
            <MetricRow key={m.key} label={m.label} score={scores[m.key]} icon={m.icon} />
          ))}
        </div>
      </div>
      {advancedDetail ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)]/50"
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[color:var(--t1)]">Detailed performance chart</span>
              <span className="mt-0.5 block text-[11px] font-normal text-[color:var(--t2)]">
                Radar view · conversation, voice, and outcomes
              </span>
            </span>
            {showAdvanced ? (
              <ChevronUp className="size-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
            ) : (
              <ChevronDown className="size-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
            )}
          </button>
          {showAdvanced ? (
            <div className="border-t border-[color:var(--line2)] bg-[color:var(--s1)]/50 px-4 py-6 sm:px-6 sm:py-7">
              {advancedDetail}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function AnalysisDebriefSummary({
  paragraphs,
}: {
  paragraphs: string[];
}) {
  return (
    <section aria-labelledby="debrief-heading" className="space-y-3">
      <h2 id="debrief-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Summary
      </h2>
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-4 sm:px-5 sm:py-5')}>
        <ul className="space-y-3">
          {paragraphs.map((p, i) => {
            const parts = p.split(/\*\*(.+?)\*\*/g);
            return (
              <li key={i} className="flex gap-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                <span>
                  {parts.map((part, j) =>
                    j % 2 === 1 ? (
                      <strong key={j} className="font-semibold text-[color:var(--t1)]">
                        {part}
                      </strong>
                    ) : (
                      part
                    ),
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function AnalysisInsightsGrid({
  strengths,
  improvements,
  nextSteps,
}: {
  strengths: string[];
  improvements: string[];
  nextSteps: string[];
}) {
  return (
    <section aria-labelledby="insights-heading" className="space-y-4">
      <h2 id="insights-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Coaching notes
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        <InsightList title="Strengths" items={strengths} variant="strength" />
        <InsightList title="Areas to improve" items={improvements} variant="growth" />
      </div>
      <InsightList title="Next steps" items={nextSteps} variant="next" />
    </section>
  );
}

export function CollapsibleSection({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)]/40"
      >
        <span className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</span>
          {badge ? (
            <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--t2)]">
              {badge}
            </span>
          ) : null}
        </span>
        {open ? <ChevronUp className="size-4 shrink-0 text-[color:var(--t2)]" /> : <ChevronDown className="size-4 shrink-0 text-[color:var(--t2)]" />}
      </button>
      {open ? <div className="border-t border-[color:var(--line2)] px-4 py-4">{children}</div> : null}
    </section>
  );
}

export type TranscriptCoachRow = {
  user_said: string;
  what_was_wrong?: string;
  better_approach?: string;
  coaching?: string;
};

function TranscriptCoachHint({ row }: { row: TranscriptCoachRow }) {
  const tip = row.coaching || row.what_was_wrong || row.better_approach;
  if (!tip?.trim()) return null;
  return (
    <div className="mt-2 max-w-[min(78%,42rem)] rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-3 py-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
        Coach note
      </p>
      <p className="text-[color:var(--t1)]">{tip}</p>
      {row.better_approach && row.better_approach !== tip ? (
        <p className="mt-2 text-[color:var(--t1)]">
          <span className="font-medium text-[color:var(--t2)]">Try: </span>
          &ldquo;{row.better_approach}&rdquo;
        </p>
      ) : null}
    </div>
  );
}

export function AnalysisTranscriptSection({
  messages,
  coachByIndex,
  personaLabel,
  emptyHint,
  showCoachPendingHint,
}: {
  messages: TranscriptLine[];
  coachByIndex: Map<number, TranscriptCoachRow>;
  personaLabel: string;
  emptyHint?: string;
  showCoachPendingHint?: boolean;
}) {
  const mapped: TranscriptLine[] = messages;

  return (
    <section aria-labelledby="transcript-heading" className="space-y-3">
      <h2 id="transcript-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Conversation
      </h2>
      <div
        className={cn(
          ENTERPRISE_SURFACE_STATIC,
          'flex h-[min(520px,calc(100dvh-12rem))] flex-col overflow-hidden',
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          {mapped.length === 0 ? (
            <p className="px-6 py-16 text-center text-[13px] text-[color:var(--t2)]">
              {emptyHint ?? 'No transcript saved for this session.'}
            </p>
          ) : (
            <div className="space-y-4 px-5 py-6 sm:px-6">
              {showCoachPendingHint ? (
                <p className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-3 py-2.5 text-[12px] text-[color:var(--t2)]">
                  Line-by-line coach notes appear under your messages once analysis finishes.
                </p>
              ) : null}
              {mapped.map((msg, i) => {
                const isUser = msg.speaker === 'user';
                const coachRow = isUser ? coachByIndex.get(i) : undefined;
                return (
                  <div key={`${msg.timestamp}-${i}`}>
                    <div className={cn('flex items-start gap-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
                      <div
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-full border',
                          isUser
                            ? 'border-[color:color-mix(in_oklab,var(--sn-red)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--sn-red)_10%,var(--s2))] text-[color:var(--sn-red)]'
                            : 'border-[color:var(--blue)]/35 bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
                        )}
                        aria-hidden
                      >
                        {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
                      </div>
                      <div
                        className={cn(
                          'max-w-[min(78%,42rem)] border px-4 py-3',
                          isUser
                            ? 'rounded-tl-xl rounded-bl-xl rounded-br-xl rounded-tr-sm border-[color:var(--line2)] bg-[color:var(--s1)]'
                            : 'rounded-tr-xl rounded-bl-xl rounded-br-xl rounded-tl-sm border-[color:var(--line2)] bg-[color:var(--s2)]',
                        )}
                      >
                        <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                          <span>{isUser ? 'You' : personaLabel}</span>
                        </div>
                        <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">{msg.text}</p>
                      </div>
                    </div>
                    {coachRow ? (
                      <div className={cn('flex', isUser ? 'justify-end pr-12' : 'justify-start pl-12')}>
                        <TranscriptCoachHint row={coachRow} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function AnalysisFooterActions({ children }: { children: ReactNode }) {
  return (
    <footer className="flex flex-wrap items-center gap-3 pt-8">{children}</footer>
  );
}
