'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, ChevronRight, Gauge } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { cn } from '@/lib/utils';
import { trainingPracticeHistoryPaths } from '@/features/training/trainingPracticeHistoryConfig';
import {
  RepAnalyticsCardHeader,
  RepScoreBar,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';

export type VoiceSessionMetric = {
  id: string;
  title: string;
  completed_at: string | null;
  duration_seconds: number;
  overall_score: number;
  dimensions: {
    tonality: number;
    pacing: number;
    objection_handling: number;
    talk_listen_ratio: number;
  };
  has_audio: boolean;
  wpm: number | null;
  filler_count: number | null;
  scores: Record<string, number>;
  strengths: string[];
  improvements: string[];
  next_steps?: string[];
  better_lines?: string[];
};

export type CallProfileData = {
  calls_analyzed: number;
  dimensions: {
    tonality: number;
    pacing: number;
    objection_handling: number;
    talk_listen_ratio: number;
  } | null;
  voice: {
    sessions_with_audio: number;
    avg_wpm: number | null;
    avg_filler_count: number | null;
    scores: Record<string, number>;
    top_strengths: string[];
    top_improvements: string[];
  } | null;
  sessions: VoiceSessionMetric[];
};

const HEAD =
  'sticky top-0 z-10 bg-[color:var(--s1)] text-sn-xs font-semibold uppercase tracking-[0.06em] !text-[color:var(--t2)] dark:bg-[color:var(--s3)]';

const CALLS_PER_PAGE = 8;

const VOICE_METRICS = [
  ['vocal_confidence', 'Voice confidence'],
  ['energy_enthusiasm', 'Energy'],
  ['speaking_pace', 'Speaking pace'],
  ['filler_words', 'Verbal clarity'],
  ['pause_quality', 'Pause quality'],
] as const;

function formatDate(value: string | null): string {
  if (!value) return 'Saved call';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Saved call';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ScoreTile({ label, score }: { label: string; score: number | null }) {
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">{label}</p>
      <p className={cn('mt-1.5 text-xl font-medium tabular-nums leading-none', score != null ? scoreTextTone(score) : 'text-[color:var(--t3)]')}>
        {score != null ? Math.round(score) : '—'}
      </p>
      <RepScoreBar score={score ?? 0} className="mt-2.5" />
    </div>
  );
}

function NoteList({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) {
    return <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{empty}</p>;
  }
  return (
    <ul className="mt-2 space-y-2">
      {items.map((item) => (
        <li
          key={item}
          className="flex gap-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)] before:mt-2 before:size-1.5 before:shrink-0 before:rounded-full before:bg-[color:var(--blue)] before:content-['']"
        >
          {humanizeDisplayText(item)}
        </li>
      ))}
    </ul>
  );
}

function SessionDetail({
  session,
  onClose,
}: {
  session: VoiceSessionMetric | null;
  onClose: () => void;
}) {
  const minutes = session && session.duration_seconds > 0 ? Math.max(1, Math.round(session.duration_seconds / 60)) : null;
  const historyHref = session ? trainingPracticeHistoryPaths('rep').feedbackHref(session.id) : '/hatch/learn/history';
  const voiceRows = session
    ? VOICE_METRICS.filter(([key]) => session.scores[key] != null)
    : [];
  const showVoiceExtras = Boolean(
    session && (session.wpm != null || session.filler_count != null || voiceRows.length),
  );

  return (
    <Dialog open={session != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent placement="right" className="gap-0 overflow-hidden bg-[color:var(--s1)] p-0">
        {session ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="shrink-0 border-b border-[color:var(--line2)] px-6 pb-5 pt-6 pr-14">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Call</p>
              <DialogHeader className="mt-1 space-y-1 text-left">
                <DialogTitle className="text-left text-[1.15rem] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                  {humanizeDisplayText(session.title)}
                </DialogTitle>
                <DialogDescription className="text-left text-sn-sm text-[color:var(--t2)]">
                  {formatDate(session.completed_at)}
                  {minutes != null ? ` · ${minutes} min` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className={cn('text-[2.5rem] font-medium leading-none tabular-nums tracking-[-0.04em]', scoreTextTone(session.overall_score))}>
                  {session.overall_score}
                </span>
                <span className="text-sn-sm text-[color:var(--t3)]">/100</span>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <section>
                <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Scores</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <ScoreTile label="Tonality" score={session.dimensions.tonality} />
                  <ScoreTile label="Pacing" score={session.dimensions.pacing} />
                  <ScoreTile label="Talk / listen" score={session.dimensions.talk_listen_ratio} />
                  <ScoreTile label="Objections" score={session.dimensions.objection_handling ?? null} />
                </div>
              </section>

              <section>
                <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">What to improve</p>
                <NoteList items={session.improvements} empty="No coaching notes for this call." />
              </section>

              <section>
                <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">What went well</p>
                <NoteList items={session.strengths} empty="No strengths saved for this call." />
              </section>

              {showVoiceExtras ? (
                <section>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Voice</p>
                  {(session.wpm != null || session.filler_count != null) ? (
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      {session.wpm != null ? (
                        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Words per minute</p>
                          <p className="mt-1.5 text-xl font-medium tabular-nums leading-none text-[color:var(--t1)]">{session.wpm}</p>
                        </div>
                      ) : null}
                      {session.filler_count != null ? (
                        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Fillers</p>
                          <p className="mt-1.5 text-xl font-medium tabular-nums leading-none text-[color:var(--t1)]">{session.filler_count}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {voiceRows.length ? (
                    <div className="mt-3 space-y-3">
                      {voiceRows.map(([key, label]) => {
                        const score = session.scores[key];
                        return (
                          <div key={key}>
                            <div className="mb-1.5 flex items-center justify-between gap-3 text-sn-sm">
                              <span className="text-[color:var(--t2)]">{label}</span>
                              <span className={cn('tabular-nums font-medium', scoreTextTone(score))}>{Math.round(score)}</span>
                            </div>
                            <RepScoreBar score={score} />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </section>
              ) : null}
            </div>

            <div className="shrink-0 border-t border-[color:var(--line2)] px-6 py-4">
              <Link href={historyHref} className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'w-full')}>
                Open full recap
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function RepVoiceAnalytics({ profile }: { profile: CallProfileData | null | undefined }) {
  const [selected, setSelected] = useState<VoiceSessionMetric | null>(null);
  const [page, setPage] = useState(1);
  const sessions = profile?.sessions ?? [];
  const totalPages = Math.max(1, Math.ceil(sessions.length / CALLS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * CALLS_PER_PAGE;
  const pageSessions = sessions.slice(start, start + CALLS_PER_PAGE);

  if (!profile || sessions.length === 0) return null;

  return (
    <section aria-label="Call by call voice" className={REP_ANALYTICS_CARD_SURFACE}>
      <div className="px-5 pt-5 sm:px-6">
        <RepAnalyticsCardHeader
          icon={Gauge}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Call by call voice"
          info="Select a row for the full score breakdown."
        />
      </div>
      <div className="overflow-x-auto">
        <table className="sn-table-05 w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[color:var(--line2)]">
              {['Call', 'Overall', 'Tonality', 'Pacing', 'Talk / listen', ''].map((label) => (
                <th key={label || 'open'} className={HEAD}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageSessions.map((session) => (
              <tr
                key={session.id}
                tabIndex={0}
                onClick={() => setSelected(session)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelected(session);
                  }
                }}
                className={cn(
                  'cursor-pointer hover:bg-[color:var(--s3)]/50',
                  selected?.id === session.id && 'bg-[color:var(--s3)]/70',
                )}
              >
                <td>
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-semibold text-[color:var(--t1)]">{humanizeDisplayText(session.title)}</p>
                    {session.id === sessions[0]?.id ? (
                      <span className="shrink-0 rounded-md bg-blue-500/12 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-blue-700 dark:text-blue-300">
                        Latest
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{formatDate(session.completed_at)}</p>
                </td>
                <td className={cn('font-bold tabular-nums', scoreTextTone(session.overall_score))}>{session.overall_score}</td>
                <td className={cn('font-semibold tabular-nums', scoreTextTone(session.dimensions.tonality))}>{session.dimensions.tonality}</td>
                <td className={cn('font-semibold tabular-nums', scoreTextTone(session.dimensions.pacing))}>{session.dimensions.pacing}</td>
                <td className={cn('font-semibold tabular-nums', scoreTextTone(session.dimensions.talk_listen_ratio))}>{session.dimensions.talk_listen_ratio}</td>
                <td>
                  <ChevronRight className="size-4 text-[color:var(--t3)]" aria-hidden />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DataTablePagination
        className="border-t border-[color:var(--line2)] px-5 py-3 sm:px-6"
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={sessions.length}
        itemsPerPage={CALLS_PER_PAGE}
        onPageChange={setPage}
      />
      <SessionDetail session={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
