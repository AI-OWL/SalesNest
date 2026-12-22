'use client';

import { Button } from '@/components/ui/button';

/** Align with backend GRADEABILITY_MIN_SECONDS (default 20). */
const MIN_SECONDS = 20;

export type SessionInsufficientReason =
  | 'too_short'
  | 'no_speech'
  | 'abandoned'
  | 'incomplete'
  | 'evaluation_unavailable';

interface TooShortSessionNoticeProps {
  durationSeconds: number;
  personaName: string;
  onBackToTraining: () => void;
  reason?: SessionInsufficientReason;
}

function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TooShortSessionNotice({
  durationSeconds,
  personaName: _personaName,
  onBackToTraining,
  reason = 'incomplete',
}: TooShortSessionNoticeProps) {
  const durationLabel = formatDuration(durationSeconds);
  const unavailable = reason === 'evaluation_unavailable';
  const title = unavailable
    ? 'Evaluation unavailable'
    : 'Incomplete practice session';
  const body = unavailable
    ? 'A technical issue prevented reliable evaluation of this call. Overall score: N/A. Retry the practice call if possible — we will not invent coaching without a trusted transcript.'
    : `There was insufficient conversation to accurately evaluate your sales performance. Duration: ${durationLabel}. Overall score: N/A. Complete more of the scenario to receive meaningful coaching.`;

  return (
    <div className="report-card flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="mb-2 text-lg font-medium text-foreground">{title}</p>
        <p className="mb-1 text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
          Overall score: N/A
        </p>
        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{body}</p>
        <Button className="w-full" size="lg" onClick={onBackToTraining}>
          Back to training
        </Button>
      </div>
    </div>
  );
}

export { MIN_SECONDS as MIN_SESSION_SECONDS_FOR_REPORT };
