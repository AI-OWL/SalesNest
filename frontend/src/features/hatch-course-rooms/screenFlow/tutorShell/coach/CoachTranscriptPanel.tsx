'use client';

/**
 * Left tutor panel — Brilliant-style (sandbox match):
 * voice beat history (old muted, present highlighted) + chat input.
 * Opening must not interrupt coach voice.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Mic, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { readBlockTutorChat } from '@/features/hatch-learning/api';
import { TutorAvatar, type TutorAvatarState } from './TutorAvatar';

const fontApp = 'var(--font-app)';

/** Left tutor column width — matches sandbox. */
export const COACH_PANEL_WIDTH = 340;

type ChatMessage = {
  id: string;
  role: 'user' | 'tutor';
  text: string;
};

export interface CoachTranscriptPanelProps {
  resetKey: string;
  moduleId?: string;
  blockId?: string;
  sectionHeading?: string;
  onClose: () => void;
  voiceBeats?: string[];
  activeBeatIndex?: number;
  avatarState?: TutorAvatarState;
  onCelebrateComplete?: () => void;
}

function messageFadeStyle(index: number, total: number): CSSProperties {
  if (total <= 1) return {};
  const distanceFromLatest = total - 1 - index;
  if (distanceFromLatest <= 0) return {};
  const opacity = Math.max(0.38, 0.72 - distanceFromLatest * 0.12);
  return { opacity };
}

function ChatMessageBubble({
  message,
  index,
  total,
  isLatest,
}: {
  message: ChatMessage;
  index: number;
  total: number;
  isLatest: boolean;
}) {
  const isUser = message.role === 'user';
  const isLatestTutor = isLatest && !isUser;
  const isOldTutor = !isUser && !isLatest;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className={cn(
        'transition-[opacity,filter] duration-300 ease-out',
        isUser ? 'flex justify-end' : 'flex justify-start',
      )}
      style={isLatest ? undefined : messageFadeStyle(index, total)}
      aria-disabled={isOldTutor || undefined}
    >
      <div
        className={cn(
          'max-w-[92%] text-[14px] leading-snug',
          isUser
            ? cn(
                'rounded-xl rounded-br-md px-3 py-1.5',
                'bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))]',
                'text-[color:color-mix(in_oklab,var(--t1)_75%,var(--t2))]',
              )
            : isLatestTutor
              ? cn(
                  'rounded-xl px-3 py-2',
                  'border border-[color:var(--bb)] bg-[color:var(--s1)]',
                  'text-[color:var(--t1)] font-medium',
                  'shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_18%,transparent),0_0_20px_color-mix(in_oklab,var(--blue)_12%,transparent)]',
                )
              : cn(
                  'rounded-xl px-3 py-2',
                  'border border-transparent bg-transparent',
                  'text-[color:var(--t3)]',
                  'pointer-events-none select-none',
                ),
        )}
      >
        <p className="whitespace-pre-wrap">{message.text}</p>
      </div>
    </motion.div>
  );
}

function TypingDots() {
  return (
    <div
      className="flex items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5"
      aria-label="Tutor is typing"
      aria-live="polite"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--blue)] animate-pulse"
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

export function CoachTranscriptPanel({
  resetKey,
  moduleId,
  blockId,
  sectionHeading,
  onClose,
  voiceBeats = [],
  activeBeatIndex = -1,
  avatarState = 'idle',
  onCelebrateComplete,
}: CoachTranscriptPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const msgIdRef = useRef(0);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const nextMsgId = useCallback(() => {
    msgIdRef.current += 1;
    return `msg-${msgIdRef.current}`;
  }, []);

  useEffect(() => {
    setDraft('');
    setBusy(false);
    setTyping(false);
    setMessages([]);
  }, [resetKey, moduleId, blockId]);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, [resetKey]);

  const shownBeats =
    activeBeatIndex >= 0
      ? voiceBeats.slice(0, Math.min(activeBeatIndex + 1, voiceBeats.length))
      : voiceBeats.slice(0, Math.max(voiceBeats.length ? 1 : 0, 0));

  const voiceMessages: ChatMessage[] = shownBeats.map((text, i) => ({
    id: `voice-${resetKey}-${i}`,
    role: 'tutor' as const,
    text,
  }));

  const thread: ChatMessage[] = [...voiceMessages, ...messages];
  const showTyping = typing;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.length, busy, typing, activeBeatIndex]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy || typing) return;

    const mid = moduleId?.trim() ?? '';
    const bid = blockId?.trim() ?? '';
    if (!mid || !bid) {
      setDraft('');
      setMessages((prev) => [
        ...prev,
        { id: nextMsgId(), role: 'user', text },
        {
          id: nextMsgId(),
          role: 'tutor',
          text: 'Chat isn’t available for this preview — keep following the coach lines above.',
        },
      ]);
      return;
    }

    setDraft('');
    setBusy(true);
    setTyping(true);
    setMessages((prev) => [...prev, { id: nextMsgId(), role: 'user', text }]);

    const { data, error } = await readBlockTutorChat(mid, bid, text);
    setBusy(false);
    setTyping(false);

    setMessages((prev) => [
      ...prev,
      {
        id: nextMsgId(),
        role: 'tutor',
        text: data?.answer || error || 'Tutor is unavailable right now.',
      },
    ]);
  }, [draft, busy, typing, moduleId, blockId, nextMsgId]);

  return (
    <aside
      className="flex h-full min-h-0 flex-col bg-[color:var(--bg)]"
      style={{ fontFamily: fontApp, width: COACH_PANEL_WIDTH }}
      aria-label="Tutor chat"
    >
      <div className="flex shrink-0 items-start px-2.5 pb-0.5 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          aria-label="Close tutor panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-10 bg-gradient-to-b from-[color:var(--bg)] to-transparent"
        />
        <div
          ref={scrollRef}
          className="h-full space-y-2.5 overflow-y-auto px-3.5 pb-2 pt-1"
        >
          {thread.length === 0 && !showTyping ? (
            <p className="px-1 pt-6 text-center text-[13px] text-[color:var(--t3)]">
              Coach lines appear here as the lesson speaks.
            </p>
          ) : null}
          {thread.map((m, i) => (
            <ChatMessageBubble
              key={m.id}
              message={m}
              index={i}
              total={thread.length}
              isLatest={i === thread.length - 1 && !showTyping}
            />
          ))}
          <AnimatePresence>
            {showTyping ? (
              <motion.div
                key="typing"
                className="flex justify-start"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <TypingDots />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <form
        className="relative flex shrink-0 flex-col gap-1.5 bg-[color:var(--bg)] px-2.5 pb-2.5 pt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TutorAvatar
          size="sm"
          state={avatarState}
          onCelebrateComplete={onCelebrateComplete}
          onClick={onClose}
          aria-label="Close tutor panel"
          className="self-start"
        />

        <div className="relative w-full min-w-0">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            disabled={busy || typing}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="How can I help?"
            aria-label={
              sectionHeading
                ? `Ask about ${sectionHeading}`
                : 'Ask the tutor'
            }
            className={cn(
              'w-full rounded-full border border-[color:var(--line2)]',
              'bg-[color:var(--s1)] py-3 pl-4 pr-10 text-sm text-[color:var(--t1)]',
              'placeholder:text-[color:var(--t3)]',
              'focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
              'disabled:opacity-60',
            )}
          />
          <button
            type="button"
            disabled
            tabIndex={-1}
            aria-label="Voice input (coming soon)"
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[color:var(--t2)] opacity-80"
          >
            <Mic className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
