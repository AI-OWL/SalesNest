'use client';

import { Button } from '@/components/ui/button';

const MIN_SECONDS = 30;

interface TooShortSessionNoticeProps {
  durationSeconds: number;
  personaName: string;
  onBackToTraining: () => void;
}

export function TooShortSessionNotice({
  durationSeconds,
  personaName,
  onBackToTraining,
}: TooShortSessionNoticeProps) {
  return (
    <div className="report-card flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="mb-2 text-lg font-medium text-foreground">Call a bit longer for a full report</p>
        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
          This session was about <strong className="text-foreground">{durationSeconds}s</strong>. For
          meaningful analysis and scoring we need at least <strong className="text-foreground">{MIN_SECONDS} seconds</strong> of
          conversation with {personaName || 'the prospect'} , say hello, handle an objection, or practice your
          pitch so we can coach you.
        </p>
        <Button className="w-full" size="lg" onClick={onBackToTraining}>
          Back to training
        </Button>
      </div>
    </div>
  );
}

export { MIN_SECONDS as MIN_SESSION_SECONDS_FOR_REPORT };
