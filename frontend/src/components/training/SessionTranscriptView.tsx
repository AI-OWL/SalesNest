'use client';

import Link from 'next/link';
import { ArrowLeft, Clock3, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TranscriptMessagePanel } from './TranscriptMessagePanel';

export type TranscriptLine = {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
};

type SessionTranscriptViewProps = {
  backHref: string;
  backLabel?: string;
  durationSeconds?: number;
  messages: TranscriptLine[];
  isLoading?: boolean;
  loadError?: string | null;
  onDownload?: () => void;
  sessionLabel?: string;
};

function formatDuration(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function SessionTranscriptView({
  backHref,
  backLabel = 'Back to practice history',
  durationSeconds = 0,
  messages,
  isLoading = false,
  loadError = null,
  onDownload,
  sessionLabel,
}: SessionTranscriptViewProps) {
  return (
    <div className="sn-dashboard-readable w-full space-y-8">
      <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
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
              {sessionLabel ?? 'Training Hub'}
            </p>
            <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Session transcript
            </h1>
            <p className="max-w-lg text-[13px] leading-relaxed text-[color:var(--t2)]">
              Replay what you and the practice persona said on this call.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {typeof durationSeconds === 'number' && durationSeconds > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
                <Clock3 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                {formatDuration(durationSeconds)} on call
              </span>
            )}
            <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
              {messages.length} message{messages.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {onDownload && (
          <Button
            type="button"
            onClick={onDownload}
            disabled={messages.length === 0}
            variant="outline"
            className="h-9 shrink-0 gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[13px] font-semibold text-[color:var(--t1)] shadow-none hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)] disabled:opacity-45"
          >
            <Download className="size-4 text-[color:var(--blue)]" aria-hidden />
            Download
          </Button>
        )}
      </header>

      <TranscriptMessagePanel
        messages={messages}
        isLoading={isLoading}
        loadError={loadError}
      />
    </div>
  );
}
