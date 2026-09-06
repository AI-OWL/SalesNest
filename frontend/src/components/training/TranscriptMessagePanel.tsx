'use client';

import type { ReactNode } from 'react';
import { Bot, MessageSquare, User } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import type { TranscriptLine } from './SessionTranscriptView';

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

function TranscriptEmptyState({ variant }: { variant: 'empty' | 'error' | 'missing' }) {
  const isError = variant === 'error';
  const missing = variant === 'missing';
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center sm:py-20">
      <div
        className={cn(
          'mb-5 flex size-14 items-center justify-center rounded-2xl border',
          isError
            ? 'border-red-400/25 bg-red-500/8 text-red-300'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--blue)]',
        )}
        aria-hidden
      >
        <MessageSquare className="size-7" strokeWidth={1.75} />
      </div>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
        {isError ? "Couldn't load this replay" : missing ? 'Replay was not saved' : 'No replay saved yet'}
      </h2>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
        {isError
          ? 'Something hiccuped while loading the call. Try again from your practice history.'
          : missing
            ? 'Coaching used this call, but the conversation file was not stored. Download is disabled until a replay exists.'
            : 'Finish a call and your chat style replay will show up here in a few seconds.'}
      </p>
    </div>
  );
}

function TranscriptScrollArea({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--line2)_transparent]">
      {children}
    </div>
  );
}

function TranscriptSkeleton() {
  return (
    <div className="space-y-5 px-5 py-6 sm:px-6">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={cn('flex gap-3', i % 2 === 0 ? 'justify-start' : 'justify-end')}>
          <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-[color:var(--s2)]" />
          <div
            className={cn(
              'animate-pulse rounded-xl bg-[color:var(--s2)]',
              i % 2 === 0 ? 'h-20 w-[min(72%,28rem)]' : 'h-16 w-[min(64%,24rem)]',
            )}
          />
        </div>
      ))}
    </div>
  );
}

function TimeDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <div className="h-px flex-1 bg-[color:var(--line2)]" />
      <span className="text-[11px] text-[color:var(--t3)]">{label}</span>
      <div className="h-px flex-1 bg-[color:var(--line2)]" />
    </div>
  );
}

export function TranscriptThread({ messages }: { messages: TranscriptLine[] }) {
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-6">
      {messages.map((message, index) => {
        const isUser = message.speaker === 'user';
        const showDivider = index > 0 && index % 6 === 0;
        const elapsedMins = Math.round((index / messages.length) * 10);

        return (
          <div key={`${message.timestamp}-${index}`}>
            {showDivider ? <TimeDivider label={`${elapsedMins} min elapsed`} /> : null}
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
                    ? 'rounded-tl-xl rounded-bl-xl rounded-br-xl rounded-tr-sm border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_0_rgba(255,255,255,0.04)]'
                    : 'rounded-tr-xl rounded-bl-xl rounded-br-xl rounded-tl-sm border-[color:var(--line2)] bg-[color:var(--s2)]',
                )}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    {isUser ? 'You' : 'Buyer'}
                  </span>
                  <time className="text-[11px] tabular-nums text-[color:var(--t3)]">
                    {formatTimestamp(message.timestamp)}
                  </time>
                </div>
                <p className="text-[14px] leading-[1.65] text-[color:var(--t1)]">
                  {humanizeDisplayText(message.text)}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

type TranscriptMessagePanelProps = {
  messages: TranscriptLine[];
  isLoading?: boolean;
  loadError?: string | null;
  coachingReady?: boolean;
  /** Tailwind height class for the panel shell */
  heightClass?: string;
  className?: string;
};

export function TranscriptMessagePanel({
  messages,
  isLoading = false,
  loadError = null,
  coachingReady = false,
  heightClass = 'h-[min(600px,calc(100dvh-14rem))]',
  className,
}: TranscriptMessagePanelProps) {
  const hasMessages = messages.length > 0;
  const showError = Boolean(loadError) && !isLoading;
  const emptyVariant = showError ? 'error' : coachingReady ? 'missing' : 'empty';

  return (
    <section
      aria-label="Call replay"
      className={cn(ENTERPRISE_SURFACE_STATIC, heightClass, 'flex flex-col overflow-hidden', className)}
    >
      {isLoading ? (
        <TranscriptScrollArea>
          <TranscriptSkeleton />
        </TranscriptScrollArea>
      ) : showError || !hasMessages ? (
        <TranscriptScrollArea>
          <div className="flex min-h-full flex-col items-center justify-center">
            <TranscriptEmptyState variant={emptyVariant} />
          </div>
        </TranscriptScrollArea>
      ) : (
        <TranscriptScrollArea>
          <TranscriptThread messages={messages} />
        </TranscriptScrollArea>
      )}
    </section>
  );
}
