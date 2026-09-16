'use client';

import { ArrowLeft, Download, RotateCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PracticePersonaCard } from '@/features/training/components/PracticePersonaCard';
import {
  PracticeConversationTranscript,
  type UserTurnCoaching,
} from '@/features/training/components/PracticeConversationTranscript';
import type { SessionScores } from '@/types';

type TranscriptMessage = {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
};

type ScoreData = {
  scores: SessionScores;
  strengths: string[];
  improvements: string[];
  next_steps: string[];
};

function scoreTier(s: number) {
  if (s >= 80) return { label: 'Excellent', color: '#22C55E' };
  if (s >= 65) return { label: 'Good', color: '#3B82F6' };
  if (s >= 50) return { label: 'Developing', color: '#F59E0B' };
  return { label: 'Needs practice', color: '#E53935' };
}

const SCORE_LABELS: { key: keyof SessionScores; label: string }[] = [
  { key: 'tonality', label: 'Tonality' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'objection_handling', label: 'Objections' },
  { key: 'talk_listen_ratio', label: 'Talk / listen' },
  { key: 'emotional_handling', label: 'Emotional handling' },
];

export function PracticeResultsExperience({
  customerName,
  scenario,
  industry,
  discType,
  personalityType,
  scoreData,
  transcript,
  coachingByIndex,
  userTurns,
  aiTurns,
  scoringError,
  isGenerating,
  onBack,
  onPracticeAgain,
  onDownloadTranscript,
  onRetryScoring,
  onRerunAnalysis,
}: {
  customerName: string;
  scenario?: string;
  industry?: string;
  discType?: string;
  personalityType?: string;
  scoreData: ScoreData | null;
  transcript: TranscriptMessage[];
  coachingByIndex: Map<number, UserTurnCoaching>;
  userTurns: number;
  aiTurns: number;
  scoringError: string | null;
  isGenerating: boolean;
  onBack: () => void;
  onPracticeAgain: () => void;
  onDownloadTranscript: () => void;
  onRetryScoring: () => void;
  onRerunAnalysis: () => void;
}) {
  const scores = scoreData?.scores;
  const overall = Math.round(scores?.overall ?? 0);
  const tier = scoreTier(overall);
  const personaMeta = [
    industry,
    discType ? `DISC ${discType}` : null,
    personalityType,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="w-full bg-[color:var(--bg)] text-[color:var(--t1)]">
      <div className="mx-auto w-full max-w-3xl px-6 pb-24 pt-8 sm:px-8 sm:pt-12">
        <button
          type="button"
          onClick={onBack}
          className="mb-8 inline-flex items-center gap-2 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to Training Hub
        </button>

        <header className="mb-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
            Practice analysis
          </p>
          <h1 className="mt-2 text-[clamp(1.5rem,4vw,2rem)] font-semibold tracking-tight">How you did</h1>
          <PracticePersonaCard
            variant="summary"
            name={customerName}
            meta={personaMeta || undefined}
            scenarioTitle={scenario}
          />
        </header>

        {scoringError && !isGenerating ? (
          <div className="mb-8 flex flex-col gap-3 rounded-xl bg-red-500/8 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[14px] text-red-200">{scoringError}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={onRetryScoring}
              className="shrink-0 gap-2 border-red-500/30 text-red-200 hover:bg-red-500/10"
            >
              <RotateCw className="h-4 w-4" /> Retry
            </Button>
          </div>
        ) : null}

        {scoreData && scores ? (
          <section className="mb-14 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                  Overall score
                </p>
                <p className="mt-1 text-[3rem] font-semibold tabular-nums leading-none" style={{ color: tier.color }}>
                  {overall}
                </p>
                <p className="mt-2 text-[14px] text-[color:var(--t2)]">{tier.label}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {transcript.length > 0 ? (
                  <Button type="button" variant="outline" onClick={onDownloadTranscript} className="rounded-lg border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:bg-[color:var(--s2)] dark:border-transparent dark:bg-transparent dark:hover:bg-[color:var(--s2)]">
                    <Download className="mr-2 h-4 w-4" /> Download
                  </Button>
                ) : null}
                {userTurns > 0 ? (
                  <Button type="button" variant="outline" disabled={isGenerating} onClick={onRerunAnalysis} className="rounded-lg border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:bg-[color:var(--s2)] dark:border-transparent dark:bg-transparent dark:hover:bg-[color:var(--s2)]">
                    <Sparkles className="mr-2 h-4 w-4 text-[color:var(--blue)]" /> Re-run analysis
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SCORE_LABELS.filter(
                ({ key }) => key !== 'emotional_handling' || scores.emotional_handling != null,
              ).map(({ key, label }) => (
                <div key={key} className="rounded-xl bg-[color:var(--s2)]/70 px-4 py-3">
                  <p className="text-[11px] text-[color:var(--t3)]">{label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {Math.round(Number(scores[key] ?? 0))}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-8 sm:grid-cols-2">
              <div>
                <h2 className="text-[12px] font-semibold uppercase tracking-wide text-emerald-300/90">Strengths</h2>
                <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-[color:var(--t2)]">
                  {(scoreData.strengths.length ? scoreData.strengths : ['No strengths listed yet.']).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="text-[12px] font-semibold uppercase tracking-wide text-amber-300/90">Grow next</h2>
                <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-[color:var(--t2)]">
                  {(scoreData.improvements.length ? scoreData.improvements : ['No growth areas listed yet.']).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {scoreData.next_steps.length > 0 ? (
              <div className="rounded-xl bg-[color:var(--s2)]/50 px-5 py-4">
                <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Next steps</h2>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px] text-[color:var(--t2)]">
                  {scoreData.next_steps.slice(0, 4).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : null}

            {userTurns + aiTurns > 0 ? (
              <p className="text-[13px] text-[color:var(--t3)]">
                {userTurns} of your turns · {aiTurns} from {customerName}
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-6">
          <div>
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
              Conversation & coaching
            </h2>
            <p className="mt-2 text-[14px] text-[color:var(--t2)]">
              Full transcript with suggested corrections on your lines.
            </p>
          </div>
          <PracticeConversationTranscript
            messages={transcript}
            coachingByIndex={coachingByIndex}
            buyerName={customerName}
            emptyHint={isGenerating ? 'Transcript will appear here in a moment…' : 'No transcript saved for this session.'}
          />
        </section>

        <div className="mt-14 flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={onBack} className={cn('rounded-lg border-[color:var(--line2)] bg-transparent font-medium text-[color:var(--t2)]', 'hover:bg-[color:var(--s2)]')}>
            Back to hub
          </Button>
          <Button type="button" onClick={onPracticeAgain} className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]">
            Practice again
          </Button>
        </div>
      </div>
    </div>
  );
}
