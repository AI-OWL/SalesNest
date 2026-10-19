'use client';

import { useState } from 'react';
import { Bot, ChevronDown, ChevronUp, FileText, MessageCircle, User } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';

export type PracticeTranscriptMessage = {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
};

export type PracticeTranscriptCoaching = {
  user_said?: string;
  what_was_wrong?: string;
  better_approach?: string;
  coaching?: string;
};

type PracticeTranscriptReplayProps = {
  messages: PracticeTranscriptMessage[];
  personaName?: string;
  coachingByIndex?: Map<number, PracticeTranscriptCoaching>;
  showCoachingHint?: boolean;
  defaultOpen?: boolean;
  /** When true, renders the message list only (no collapsible card chrome). */
  embedded?: boolean;
  className?: string;
  /** Fixed-height scroll area for the message list (WhatsApp-style in-panel scroll). */
  messagesViewportClassName?: string;
  /** `chat` = bubble transcript; `timeline` = compact log (Training Hub replay). */
  presentation?: 'chat' | 'timeline';
  /** When false, coaching tips are omitted (shown in What happened instead). */
  showInlineCoaching?: boolean;
  panelChrome?: 'glass' | 'enterprise';
};

function formatTime(ts: string) {
  try {
    return new Date(ts).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return ts;
  }
}

function CoachingTip({ row }: { row: PracticeTranscriptCoaching }) {
  const wrong = humanizeDisplayText(row.what_was_wrong);
  const better = humanizeDisplayText(row.better_approach || row.coaching);
  if (!wrong && !better) return null;

  return (
    <div className="mt-3 w-full max-w-lg rounded-2xl border border-amber-400/20 bg-amber-500/8 px-4 py-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className="mb-2 flex items-center gap-2 text-amber-200/90">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.08em]">Hatch tip</p>
      </div>
      {wrong ? (
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
          <span className="font-medium text-amber-100/95">Try this instead of that: </span>
          {wrong}
        </p>
      ) : null}
      {better ? (
        <p
          className={cn(
            'text-sn-base font-medium leading-relaxed text-[color:var(--t1)]',
            wrong ? 'mt-2' : '',
          )}
        >
          &ldquo;{better}&rdquo;
        </p>
      ) : null}
    </div>
  );
}

function TranscriptMessageList({
  messages,
  personaName,
  coachingByIndex,
  showCoachingHint,
  messagesViewportClassName,
  presentation = 'chat',
  showInlineCoaching = true,
}: Pick<
  PracticeTranscriptReplayProps,
  | 'messages'
  | 'personaName'
  | 'coachingByIndex'
  | 'showCoachingHint'
  | 'messagesViewportClassName'
  | 'presentation'
  | 'showInlineCoaching'
>) {
  const count = messages.length;

  if (count === 0) {
    const emptyCopy =
      presentation === 'timeline'
        ? 'When your call is saved, the full conversation will show up here line by line.'
        : 'Once the call saves, you will see a simple chat style replay here with coaching tips under your lines.';
    return (
      <div className="flex min-h-[16rem] flex-col items-center justify-center px-6 py-10 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t3)]">
          {presentation === 'timeline' ? (
            <FileText className="size-5" aria-hidden />
          ) : (
            <MessageCircle className="size-5" aria-hidden />
          )}
        </div>
        <p className="mt-4 text-sn-base font-semibold text-[color:var(--t1)]">Nothing to replay yet</p>
        <p className="mt-2 max-w-md text-sn-sm leading-relaxed text-[color:var(--t3)]">{emptyCopy}</p>
      </div>
    );
  }

  if (presentation === 'timeline') {
    return (
      <div className={cn('mx-auto w-full max-w-2xl', messagesViewportClassName)}>
        {showCoachingHint ? (
          <p className="mb-4 text-center text-sn-sm leading-relaxed text-[color:var(--t3)]">
            Coaching fixes are in{' '}
            <span className="font-medium text-[color:var(--t1)]">What happened</span> above.
          </p>
        ) : null}
        <ul className="flex flex-col gap-4">
          {messages.map((msg, index) => {
            const isUser = msg.speaker === 'user';
            const label = isUser ? 'You' : personaName;
            const body = humanizeDisplayText(msg.text);
            const timeLabel = formatTime(msg.timestamp);

            return (
              <li
                key={`${msg.timestamp}-${index}`}
                className={cn('flex gap-3 sm:gap-3.5', isUser ? 'flex-row-reverse' : 'flex-row')}
              >
                <div
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full',
                    isUser
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                  )}
                  aria-hidden
                >
                  {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
                </div>

                <div className={cn('min-w-0 max-w-[min(100%,32rem)] flex-1', isUser && 'flex flex-col items-end')}>
                  <div
                    className={cn(
                      'mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sn-xs',
                      isUser ? 'justify-end' : 'justify-start',
                    )}
                  >
                    <span className="font-semibold text-[color:var(--t1)]">{label}</span>
                    <time className="tabular-nums text-[color:var(--t3)]" dateTime={msg.timestamp}>
                      {timeLabel}
                    </time>
                  </div>
                  <div
                    className={cn(
                      'rounded-[1rem] px-4 py-3 text-sn-base leading-[1.6]',
                      isUser
                        ? 'rounded-br-sm bg-[color:var(--s2)] text-[color:var(--t1)]'
                        : 'rounded-bl-sm bg-[color:var(--s3)] text-[color:var(--t1)]',
                    )}
                  >
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{body}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'mx-auto flex max-w-3xl flex-col gap-5',
        messagesViewportClassName,
      )}
    >
      {showCoachingHint ? (
        <p className="rounded-2xl border border-[color:var(--blue)]/15 bg-[color:var(--blue)]/8 px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Hatch will drop quick tips under your lines as soon as analysis finishes.
        </p>
      ) : null}

      {messages.map((msg, index) => {
        const isUser = msg.speaker === 'user';
        const coachRow = showInlineCoaching && isUser ? coachingByIndex?.get(index) : undefined;
        const label = isUser ? 'You' : personaName;
        const body = humanizeDisplayText(msg.text);

        return (
          <div key={`${msg.timestamp}-${index}`} className="w-full">
            <div className={cn('flex items-end gap-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border',
                  isUser
                    ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                    : 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
                )}
                aria-hidden
              >
                {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>

              <div className={cn('min-w-0 max-w-[min(100%,34rem)]', isUser && 'text-right')}>
                <div
                  className={cn(
                    'mb-1.5 flex items-center gap-2 text-sn-xs',
                    isUser ? 'justify-end' : 'justify-start',
                  )}
                >
                  <span className="font-semibold text-[color:var(--t2)]">{label}</span>
                  <span className="text-[color:var(--t3)]">{formatTime(msg.timestamp)}</span>
                </div>

                <div
                  className={cn(
                    'rounded-2xl px-4 py-3 text-left text-sn-base leading-[1.65] shadow-[0_16px_40px_-32px_rgba(0,0,0,0.95)]',
                    isUser
                      ? 'rounded-br-md bg-[color:var(--blue)] text-white'
                      : 'rounded-bl-md border border-white/[0.07] bg-[color:var(--s2)] text-[color:var(--t1)]',
                  )}
                >
                  {body}
                </div>
              </div>
            </div>

            {coachRow ? (
              <div className={cn('mt-1 flex', isUser ? 'justify-end pr-12' : 'justify-start pl-12')}>
                <CoachingTip row={coachRow} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function PracticeTranscriptReplay({
  messages,
  personaName = 'Buyer',
  coachingByIndex,
  showCoachingHint = false,
  defaultOpen = true,
  embedded = false,
  className,
  messagesViewportClassName,
  presentation = 'chat',
  showInlineCoaching = true,
  panelChrome = 'glass',
}: PracticeTranscriptReplayProps) {
  const [open, setOpen] = useState(defaultOpen);
  const count = messages.length;
  const isTimeline = presentation === 'timeline';
  const HeaderIcon = isTimeline ? FileText : MessageCircle;

  if (embedded) {
    return (
      <div className={cn('px-1 py-1', className)}>
        <TranscriptMessageList
          messages={messages}
          personaName={personaName}
          coachingByIndex={coachingByIndex}
          showCoachingHint={showCoachingHint}
          messagesViewportClassName={messagesViewportClassName}
          presentation={presentation}
          showInlineCoaching={showInlineCoaching}
        />
      </div>
    );
  }

  return (
    <section
      className={cn(
        panelChrome === 'enterprise'
          ? cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden border-t-[3px] border-t-[color:color-mix(in_oklab,var(--blue)_55%,var(--line2))]')
          : 'overflow-hidden rounded-2xl border border-white/[0.06] bg-[color:color-mix(in_oklab,var(--s2)_88%,var(--bg))] shadow-[0_24px_60px_-48px_rgba(0,0,0,0.9)]',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors sm:px-6',
          panelChrome === 'enterprise' ? 'hover:bg-[color:var(--s2)]/40' : 'hover:bg-white/[0.02]',
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-lg',
              isTimeline
                ? 'size-9 bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]'
                : 'h-10 w-10 rounded-2xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
            )}
          >
            <HeaderIcon className={isTimeline ? 'size-4' : 'h-4.5 w-4.5'} aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
              {isTimeline ? 'Full transcript' : 'Call replay'}
            </h3>
            <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t3)]">
              {isTimeline
                ? `Chronological log of you and ${personaName}`
                : `Read what you and ${personaName} said, one line at a time`}
            </p>
          </div>
          {count > 0 ? (
            <span
              className={cn(
                'hidden rounded-full px-2.5 py-1 text-sn-xs font-semibold tabular-nums sm:inline-flex',
                isTimeline
                  ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)]'
                  : 'bg-[color:var(--s3)] font-medium text-[color:var(--t2)]',
              )}
            >
              {count} {count === 1 ? 'line' : 'lines'}
            </span>
          ) : null}
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[color:var(--t3)]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[color:var(--t3)]" />
        )}
      </button>

      {open ? (
        <div
          className={cn(
            'px-4 py-5 sm:px-6 sm:py-6',
            panelChrome === 'enterprise'
              ? 'bg-[color:var(--s1)]'
              : 'border-t border-white/[0.06] bg-[color:color-mix(in_oklab,var(--bg)_72%,transparent)]',
          )}
        >
          <TranscriptMessageList
            messages={messages}
            personaName={personaName}
            coachingByIndex={coachingByIndex}
            showCoachingHint={showCoachingHint}
            messagesViewportClassName={messagesViewportClassName}
            presentation={presentation}
            showInlineCoaching={showInlineCoaching}
          />
        </div>
      ) : null}
    </section>
  );
}
