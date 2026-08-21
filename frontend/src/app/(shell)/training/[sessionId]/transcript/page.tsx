'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clock3, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  PracticeTranscriptReplay,
  type PracticeTranscriptMessage,
} from '@/components/training/PracticeTranscriptReplay';
import { HATCH_ERROR_ALERT_BANNER_CLASS } from '@/components/hatch/hatchUiTokens';
import { authFetch } from '@/lib/api/authFetch';
import { trainingPracticeHistoryPaths } from '@/features/training/trainingPracticeHistoryConfig';

type TranscriptData = {
  session_id: string;
  transcript: PracticeTranscriptMessage[];
  duration_seconds: number;
  created_at: string;
};

function formatDuration(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatTimestamp(timestamp: string) {
  try {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return timestamp;
  }
}

export default function TranscriptPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const paths = useMemo(() => trainingPracticeHistoryPaths('admin'), []);

  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchTranscript = async () => {
      if (!sessionId) {
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }

      try {
        const res = await authFetch<TranscriptData>(
          `/api/training/sessions/${encodeURIComponent(sessionId)}/transcript`,
        );
        if (res.error || !res.data) {
          throw new Error(res.error || 'Failed to load transcript');
        }
        if (!cancelled) setTranscript(res.data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load transcript');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchTranscript();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const messages = transcript?.transcript ?? [];
  const hasTranscript = messages.some((msg) => msg.text?.trim().length > 0);

  const handleDownload = () => {
    if (!transcript || !hasTranscript) return;

    const content = messages
      .map(
        (msg) =>
          `[${formatTimestamp(msg.timestamp)}] ${msg.speaker === 'user' ? 'You' : 'Buyer'}: ${msg.text}`,
      )
      .join('\n\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `transcript-${sessionId}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="sn-dashboard-readable flex min-h-[50vh] items-center justify-center px-10 py-16">
        <RouteMorphLoading label="Loading transcript" variant="embedded" />
      </div>
    );
  }

  if (error || !transcript) {
    return (
      <div className="sn-dashboard-readable w-full bg-[color:var(--bg)] text-[color:var(--t1)] antialiased">
        <div className="mx-auto w-full max-w-[min(100%,92rem)] px-10 pb-20 pt-7">
          <div className={HATCH_ERROR_ALERT_BANNER_CLASS}>
            <p className="text-[15px] font-semibold">Transcript not available</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
              {error || 'We could not load this conversation replay.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() => router.push(paths.listHref)}
                className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                Back to practice history
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sn-dashboard-readable w-full bg-[color:var(--bg)] text-[color:var(--t1)] antialiased">
      <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-8 px-10 pb-20 pt-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <Link
              href={paths.listHref}
              className="mb-3 inline-flex items-center gap-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              Back to practice history
            </Link>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              Hatch practice
            </p>
            <h1 className="text-[clamp(1.375rem,3vw,1.75rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[color:var(--t1)]">
              Conversation transcript
            </h1>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[color:var(--s2)] px-2.5 py-1 text-[12px] text-[color:var(--t2)]">
              <Clock3 className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
              Session duration {formatDuration(transcript.duration_seconds)}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleDownload}
              disabled={!hasTranscript}
              title={hasTranscript ? 'Download transcript' : 'No transcript available for this session'}
              className="gap-2 rounded-lg border-white/[0.08] bg-transparent font-medium text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
            >
              <Download className="h-4 w-4" />
              Download
            </Button>
            <Button
              type="button"
              asChild
              className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
            >
              <Link href={paths.feedbackHref(sessionId)}>View analysis</Link>
            </Button>
          </div>
        </div>

        <section className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[color:color-mix(in_oklab,var(--s2)_88%,var(--bg))] px-4 py-5 shadow-[0_24px_60px_-48px_rgba(0,0,0,0.9)] sm:px-6">
          <PracticeTranscriptReplay embedded messages={messages} defaultOpen />
        </section>
      </div>
    </div>
  );
}
