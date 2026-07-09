'use client';

import type { ReactNode } from 'react';
import { Bot, User } from 'lucide-react';
import { cn } from '@/lib/utils';

export type PracticeTranscriptMessage = {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
};

export type UserTurnCoaching = {
  user_said: string;
  what_was_wrong?: string;
  better_approach?: string;
  coaching?: string;
};

function fmt(ts: string) {
  try {
    return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return ts;
  }
}

function CoachingNote({ row }: { row: UserTurnCoaching }) {
  const wrong = row.what_was_wrong?.trim();
  const better = row.better_approach?.trim() || row.coaching?.trim();
  if (!wrong && !better) return null;

  return (
    <div className="mt-3 space-y-2 rounded-xl bg-[color:var(--s2)]/80 px-4 py-3 text-left">
      {wrong ? (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-300/90">What to improve</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">{wrong}</p>
        </div>
      ) : null}
      {better ? (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300/90">Say this instead</p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-[color:var(--t1)]">&ldquo;{better}&rdquo;</p>
        </div>
      ) : null}
    </div>
  );
}

export function PracticeConversationTranscript({
  messages,
  coachingByIndex,
  buyerName,
  emptyHint,
}: {
  messages: PracticeTranscriptMessage[];
  coachingByIndex: Map<number, UserTurnCoaching>;
  buyerName: string;
  emptyHint?: ReactNode;
}) {
  if (messages.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-[14px] text-[color:var(--t2)]">
          {emptyHint ?? 'Conversation will appear here once your call is processed.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {messages.map((msg, i) => {
        const isUser = msg.speaker === 'user';
        const coachRow = isUser ? coachingByIndex.get(i) : undefined;

        return (
          <div key={`${msg.timestamp}-${i}`} className={cn('flex gap-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                isUser ? 'bg-emerald-500/10 text-emerald-300' : 'bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
              )}
            >
              {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>

            <div className={cn('min-w-0 max-w-[min(100%,540px)]', isUser ? 'items-end text-right' : 'items-start')}>
              <div className="mb-1 flex items-center gap-2 text-[11px] text-[color:var(--t3)]">
                <span className="font-medium">{isUser ? 'You' : buyerName}</span>
                <span>{fmt(msg.timestamp)}</span>
              </div>
              <p
                className={cn(
                  'text-[15px] leading-relaxed',
                  isUser ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                )}
              >
                {msg.text}
              </p>
              {coachRow ? <CoachingNote row={coachRow} /> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
