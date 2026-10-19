'use client';

import { useState } from 'react';
import { ChevronRight, Gauge } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  RepAnalyticsCardHeader,
  RepScoreBar,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_SURFACE } from './repAnalyticsUi';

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

function VoiceMetricGrid({ scores }: { scores: Record<string, number> }) {
  return (
    <div className="grid grid-cols-1 gap-2.5">
      {VOICE_METRICS.map(([key, label]) => {
        const score = scores[key];
        return (
          <div key={key} className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/55 px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sn-xs font-medium text-[color:var(--t2)]">{label}</span>
              <span className={cn('text-sn-sm font-bold tabular-nums', score != null ? scoreTextTone(score) : 'text-[color:var(--t3)]')}>
                {score != null ? `${Math.round(score)}/100` : '—'}
              </span>
            </div>
            <RepScoreBar score={score ?? 0} className="mt-2" />
          </div>
        );
      })}
    </div>
  );
}

function ScoreRow({ label, score }: { label: string; score: number | null }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sn-sm">
        <span className="font-medium text-[color:var(--t1)]">{label}</span>
        <span className={cn('font-bold tabular-nums', score != null ? scoreTextTone(score) : 'text-[color:var(--t3)]')}>
          {score != null ? `${Math.round(score)}/100` : '—'}
        </span>
      </div>
      <RepScoreBar score={score ?? 0} />
    </div>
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
  return (
    <Dialog open={session != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        {session ? (
          <div className="flex h-full flex-col">
            <div className="shrink-0 border-b border-[color:var(--line2)] px-5 pb-4 pt-5 pr-12">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Call breakdown</p>
              <DialogHeader className="mt-1.5 gap-1">
                <DialogTitle className="text-left text-lg font-semibold leading-6 text-[color:var(--t1)]">{session.title}</DialogTitle>
                <DialogDescription className="text-left text-sn-sm text-[color:var(--t2)]">
                  {formatDate(session.completed_at)}
                  {minutes != null ? ` · ${minutes} min` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div className="flex items-baseline gap-1">
                  <span className={cn('text-3xl font-bold tabular-nums leading-none', scoreTextTone(session.overall_score))}>{session.overall_score}</span>
                  <span className="text-sn-xs font-medium text-[color:var(--t3)]">/100</span>
                </div>
                <p className="max-w-[13rem] text-right text-sn-xs leading-5 text-[color:var(--t3)]">
                  Overall grade. Not the sum of the columns beside it.
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Focus</p>
                {session.improvements.length ? (
                  <ul className="mt-2 space-y-2">
                    {session.improvements.map((item) => (
                      <li key={item} className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-sn-sm leading-5 text-[color:var(--t1)]">
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 rounded-lg border border-[color:var(--line2)] px-3 py-2.5 text-sn-sm leading-5 text-[color:var(--t2)]">
                    No focus was saved for this call.
                  </p>
                )}
              </section>

              <section className="space-y-3 rounded-lg border border-[color:var(--line2)] px-3 py-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Saved scores</p>
                  <p className="mt-1 text-sn-xs leading-5 text-[color:var(--t3)]">
                    With audio, overall weights tonality 25%, pacing 20%, objection handling 30%, talk/listen 15%, and filler clarity 10%.
                  </p>
                </div>
                <ScoreRow label="Tonality" score={session.dimensions.tonality} />
                <ScoreRow label="Pacing" score={session.dimensions.pacing} />
                <ScoreRow label="Talk / listen" score={session.dimensions.talk_listen_ratio} />
                <ScoreRow label="Objection handling" score={session.dimensions.objection_handling ?? null} />
              </section>

              {session.has_audio ? (
                <section className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Voice measurements</p>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-lg bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t1)]">
                      {session.wpm != null ? `${session.wpm} WPM` : 'Speed not measured'}
                    </span>
                    <span className="rounded-lg bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t1)]">
                      {session.filler_count != null ? `${session.filler_count} fillers` : 'Fillers not measured'}
                    </span>
                  </div>
                  <VoiceMetricGrid scores={session.scores} />
                </section>
              ) : (
                <p className="rounded-lg border border-[color:var(--line2)] px-3 py-2.5 text-sn-sm leading-5 text-[color:var(--t2)]">
                  Speed, fillers, and confidence stay blank until this call has audio analysis.
                </p>
              )}

              <section>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Strengths</p>
                <ul className="mt-2 space-y-2">
                  {session.strengths.length ? session.strengths.map((item) => (
                    <li key={item} className="rounded-lg bg-[color:var(--s2)] px-3 py-2.5 text-sn-sm leading-5 text-[color:var(--t1)]">{item}</li>
                  )) : (
                    <li className="text-sn-sm text-[color:var(--t3)]">No strengths saved.</li>
                  )}
                </ul>
              </section>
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
    <section aria-label="Call-by-call voice" className={REP_ANALYTICS_CARD_SURFACE}>
      <div className="px-5 pt-5 sm:px-6">
        <RepAnalyticsCardHeader
          icon={Gauge}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Call-by-call voice"
          subtitle="Select a row for focus and the full score breakdown."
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
                className={cn('cursor-pointer', selected?.id === session.id && 'bg-blue-500/[0.08]')}
              >
                <td>
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-semibold text-[color:var(--t1)]">{session.title}</p>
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
