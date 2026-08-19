'use client';

/**
 * Sandbox tutor left panel — Brilliant-style:
 * voice beat history (old muted, present highlighted) + chat input.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useTutorSpeechInput } from '@/features/hatch-course-rooms/screenFlow/tutorShell/coach/useTutorSpeechInput';
import { SandboxTutorAvatarFooter } from './SandboxTutorAvatar';
import { SandboxTypingDots } from './SandboxTypingDots';
import { sandboxMockTutorReply } from './sandboxMockTutorReply';
import { SANDBOX_TUTOR_PANEL_WIDTH } from './sandboxLayoutConstants';

const fontApp = 'var(--font-app)';

type ChatMessage = {
  id: string;
  role: 'user' | 'tutor';
  text: string;
};

export { SANDBOX_TUTOR_PANEL_WIDTH };

export interface SandboxTutorChatPanelProps {
  resetKey: string;
  sectionHeading?: string;
  onClose: () => void;
  /** Coach voice beats revealed so far (old + present). */
  voiceBeats?: string[];
  /** Index of the beat currently being spoken / highlighted. */
  activeBeatIndex?: number;
}

function messageFadeStyle(index: number, total: number): CSSProperties {
  if (total <= 1) return {};
  const distanceFromLatest = total - 1 - index;
  if (distanceFromLatest <= 0) return {};
  // Older lines read as disabled / inactive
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
                  // Disabled / inactive past coach lines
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

export function SandboxTutorChatPanel({
  resetKey,
  sectionHeading,
  onClose,
  voiceBeats = [],
  activeBeatIndex = -1,
}: SandboxTutorChatPanelProps) {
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

  // Reset user chat on section change — voice beats come from props
  useEffect(() => {
    setDraft('');
    setBusy(false);
    setTyping(false);
    setMessages([]);
  }, [resetKey]);

  useEffect(() => {
    const t = window.setTimeout(
      () => inputRef.current?.focus({ preventScroll: true }),
      120,
    );
    return () => window.clearTimeout(t);
  }, []);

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

  const submitQuestion = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy || typing) return;

      setDraft('');
      setBusy(true);
      setTyping(true);
      setMessages((prev) => [...prev, { id: nextMsgId(), role: 'user', text }]);

      const answer = await sandboxMockTutorReply(text, { sectionHeading });
      setBusy(false);
      setTyping(false);

      setMessages((prev) => [
        ...prev,
        { id: nextMsgId(), role: 'tutor', text: answer },
      ]);
    },
    [busy, typing, sectionHeading, nextMsgId],
  );

  const submitQuestionRef = useRef(submitQuestion);
  submitQuestionRef.current = submitQuestion;

  const speech = useTutorSpeechInput({
    enabled: !busy && !typing,
    onInterim: (text) => setDraft(text),
    onFinal: (text) => {
      setDraft(text);
      void submitQuestionRef.current(text);
    },
  });

  useEffect(() => {
    speech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const submit = useCallback(async () => {
    speech.stop();
    await submitQuestion(draft);
  }, [draft, submitQuestion, speech]);

  return (
    <aside
      className="flex h-full min-h-0 flex-col bg-[color:var(--bg)]"
      style={{ fontFamily: fontApp, width: SANDBOX_TUTOR_PANEL_WIDTH }}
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
                <SandboxTypingDots />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <form
        className="flex shrink-0 flex-col gap-1.5 bg-[color:var(--bg)] px-2.5 pb-2.5 pt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SandboxTutorAvatarFooter className="self-end" />

        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (speech.listening) speech.stop();
              else speech.start();
            }}
            disabled={busy || typing || !speech.supported}
            aria-pressed={speech.listening}
            aria-label={speech.listening ? 'Stop listening' : 'Talk to tutor'}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors',
              speech.listening
                ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:bg-[color:var(--s2)]',
              (busy || typing || !speech.supported) && 'opacity-50',
            )}
          >
            {speech.supported ? (
              <Mic className={cn('h-4 w-4', speech.listening && 'animate-pulse')} />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
          </button>
          <input
            ref={inputRef}
            type="text"
            value={draft}
            disabled={busy || typing}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={speech.listening ? 'Listening…' : 'How can I help?'}
            className={cn(
              'min-w-0 flex-1 rounded-full border border-[color:var(--line2)]',
              'bg-[color:var(--s1)] py-2.5 px-4 text-sm text-[color:var(--t1)]',
              'placeholder:text-[color:var(--t3)]',
              'focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
              'disabled:opacity-60',
              speech.listening && 'border-[color:var(--bb)]',
            )}
          />
        </div>
        {speech.error ? (
          <p className="px-1 text-[11px] text-[color:hsl(var(--destructive))]">{speech.error}</p>
        ) : null}
      </form>
    </aside>
  );
}
