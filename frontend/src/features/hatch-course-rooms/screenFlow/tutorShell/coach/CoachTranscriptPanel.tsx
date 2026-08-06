'use client';

/**
 * Left tutor panel — Brilliant-style (sandbox match):
 * voice beat history (old muted, present highlighted) + chat input.
 * Opening must not interrupt coach voice; sending a question may take over voice.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { readBlockTutorChat } from '@/features/hatch-learning/api';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { TutorAvatar, type TutorAvatarState } from './TutorAvatar';
import {
  prefetchCoachBeat,
  speakCoachBeats,
  stopCoachSpeech,
  unlockCoachAudio,
} from './speakBeats';
import { chunkNarratableText } from './spokenBeats';

const fontApp = 'var(--font-app)';
const LOG = '[tutor-chat]';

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
  /** Parent can sync talking state (e.g. practice chrome). */
  onAvatarStateChange?: (state: TutorAvatarState) => void;
  /**
   * When the learner asks a question, parent should suspend lesson TTS so the
   * reply can own the coach voice. Cleared on panel reset, not mid-reply.
   */
  onChatVoiceActive?: (active: boolean) => void;
}

function chatLog(
  event: string,
  detail?: Record<string, unknown>,
) {
  const ts = new Date().toISOString().slice(11, 23);
  if (detail) console.log(LOG, ts, event, detail);
  else console.log(LOG, ts, event);
}

function preview(text: string, n = 48) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n)}…`;
}

/** Strip markdown / study-note chrome so chat text is speakable + readable. */
function plainTeacherText(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\bKey takeaway:\s*/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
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
  onAvatarStateChange,
  onChatVoiceActive,
}: CoachTranscriptPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const msgIdRef = useRef(0);
  const chatSpeechGenRef = useRef(0);
  /** Monotonic request id — ignore stale tutor-chat responses. */
  const requestGenRef = useRef(0);
  const mountIdRef = useRef(`m-${Math.random().toString(36).slice(2, 8)}`);

  const onAvatarStateChangeRef = useRef(onAvatarStateChange);
  onAvatarStateChangeRef.current = onAvatarStateChange;
  const onChatVoiceActiveRef = useRef(onChatVoiceActive);
  onChatVoiceActiveRef.current = onChatVoiceActive;

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatTalking, setChatTalking] = useState(false);

  const nextMsgId = useCallback(() => {
    msgIdRef.current += 1;
    return `msg-${msgIdRef.current}`;
  }, []);

  const replaceMessages = useCallback(
    (
      reason: string,
      updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[]),
    ) => {
      setMessages((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        chatLog('messages.set', {
          mount: mountIdRef.current,
          reason,
          prevCount: prev.length,
          nextCount: next.length,
          prevTail: prev[prev.length - 1]
            ? preview(prev[prev.length - 1].text)
            : null,
          nextTail: next[next.length - 1]
            ? preview(next[next.length - 1].text)
            : null,
        });
        return next;
      });
    },
    [],
  );

  const setTalking = useCallback((talking: boolean) => {
    setChatTalking(talking);
    onAvatarStateChangeRef.current?.(talking ? 'talking' : 'idle');
  }, []);

  const speakReply = useCallback(
    (answer: string) => {
      if (!narrationEnabled) return;
      const beats = chunkNarratableText(plainTeacherText(answer));
      if (beats.length < 1) return;

      unlockCoachAudio();
      stopCoachSpeech();
      const gen = ++chatSpeechGenRef.current;
      if (beats[0]) prefetchCoachBeat(beats[0]);
      if (beats[1]) prefetchCoachBeat(beats[1]);

      speakCoachBeats(beats, {
        onStart: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTalking(true);
        },
        onBeatEnd: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTalking(false);
        },
        onDone: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTalking(false);
        },
        onError: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTalking(false);
        },
      });
    },
    [narrationEnabled, setTalking],
  );

  // Reset ONLY when the lesson/screen identity changes — never when parent
  // re-creates callback props (that was clearing chat mid-reply).
  useEffect(() => {
    chatLog('panel.reset', {
      mount: mountIdRef.current,
      resetKey,
      moduleId,
      blockId,
    });
    requestGenRef.current += 1;
    chatSpeechGenRef.current += 1;
    setTalking(false);
    onChatVoiceActiveRef.current?.(false);
    setDraft('');
    setBusy(false);
    setTyping(false);
    replaceMessages('screen_reset', []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: identity only
  }, [resetKey, moduleId, blockId]);

  useEffect(() => {
    const mountId = mountIdRef.current;
    chatLog('panel.mount', { mount: mountId, resetKey });
    return () => {
      chatLog('panel.unmount', { mount: mountId, resetKey });
      requestGenRef.current += 1;
      chatSpeechGenRef.current += 1;
      onChatVoiceActiveRef.current?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, [resetKey]);

  const shownBeats =
    activeBeatIndex >= 0
      ? voiceBeats.slice(0, Math.min(activeBeatIndex + 1, voiceBeats.length))
      : voiceBeats.slice(0, Math.max(voiceBeats.length ? 1 : 0, 0));

  // Keep coach lines as older history so the learner can scroll back to them.
  const voiceMessages: ChatMessage[] = shownBeats.map((text, i) => ({
    id: `voice-${resetKey}-${i}`,
    role: 'tutor' as const,
    text,
  }));

  const thread: ChatMessage[] = [...voiceMessages, ...messages];
  const showTyping = typing;
  const displayAvatarState: TutorAvatarState = chatTalking
    ? 'talking'
    : avatarState;

  const stickToBottomRef = useRef(true);

  const onThreadScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 56;
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [thread.length, busy, typing, activeBeatIndex]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy || typing) return;

    const mid = moduleId?.trim() ?? '';
    const bid = blockId?.trim() ?? '';
    const reqId = ++requestGenRef.current;
    chatLog('submit.start', {
      mount: mountIdRef.current,
      reqId,
      question: preview(text),
    });

    unlockCoachAudio();
    // Take over voice as soon as the learner asks — don't keep lesson TTS under the reply.
    onChatVoiceActiveRef.current?.(true);
    stopCoachSpeech();
    chatSpeechGenRef.current += 1;
    setTalking(false);

    const recentLines =
      activeBeatIndex >= 0
        ? voiceBeats.slice(0, Math.min(activeBeatIndex + 1, voiceBeats.length))
        : voiceBeats.slice(0, Math.max(voiceBeats.length ? 1 : 0, 0));

    if (!mid || !bid) {
      setDraft('');
      const fallback =
        "No worries — I can help once you're in a live lesson. For now, follow the coach lines above.";
      replaceMessages('preview_fallback', (prev) => [
        ...prev,
        { id: nextMsgId(), role: 'user', text },
        { id: nextMsgId(), role: 'tutor', text: fallback },
      ]);
      speakReply(fallback);
      return;
    }

    setDraft('');
    setBusy(true);
    setTyping(true);
    replaceMessages('user_append', (prev) => [
      ...prev,
      { id: nextMsgId(), role: 'user', text },
    ]);

    const priorChat = messages
      .filter((m) => m.role === 'user' || m.role === 'tutor')
      .map((m) => ({ role: m.role, text: m.text }));

    const { data, error } = await readBlockTutorChat(
      mid,
      bid,
      text,
      recentLines,
      priorChat,
    );

    if (reqId !== requestGenRef.current) {
      chatLog('submit.stale_ignored', {
        mount: mountIdRef.current,
        reqId,
        current: requestGenRef.current,
        answer: preview(data?.answer || error || ''),
      });
      return;
    }

    setBusy(false);
    setTyping(false);

    const answer = plainTeacherText(
      data?.answer ||
        error ||
        "Hmm, I couldn't get that through. Ask me again in a second — what part feels unclear?",
    );
    chatLog('submit.answer', {
      mount: mountIdRef.current,
      reqId,
      answer_source: data?.answer_source || 'static',
      request_type: data?.request_type || null,
      coverage: data?.coverage || null,
      preview: preview(answer),
    });
    replaceMessages('tutor_append', (prev) => [
      ...prev,
      { id: nextMsgId(), role: 'tutor', text: answer },
    ]);
    speakReply(answer);
  }, [
    draft,
    busy,
    typing,
    moduleId,
    blockId,
    nextMsgId,
    speakReply,
    voiceBeats,
    activeBeatIndex,
    messages,
    replaceMessages,
    setTalking,
  ]);

  return (
    <aside
      className="flex h-full min-h-0 flex-col bg-[color:var(--bg)]"
      style={{ fontFamily: fontApp, width: COACH_PANEL_WIDTH }}
      aria-label="Tutor chat"
      data-tutor-chat-mount={mountIdRef.current}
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
          className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-8 bg-gradient-to-b from-[color:var(--bg)] to-transparent"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-6 bg-gradient-to-t from-[color:var(--bg)] to-transparent"
        />
        <div
          ref={scrollRef}
          onScroll={onThreadScroll}
          className={cn(
            'h-full min-h-0 space-y-2.5 overflow-y-auto overflow-x-hidden overscroll-contain',
            'px-3.5 pb-4 pt-2',
            'touch-pan-y [scrollbar-gutter:stable]',
            // Visible thin scrollbar so older messages are discoverable
            '[&::-webkit-scrollbar]:w-1.5',
            '[&::-webkit-scrollbar-thumb]:rounded-full',
            '[&::-webkit-scrollbar-thumb]:bg-[color:color-mix(in_oklab,var(--t3)_45%,transparent)]',
            '[&::-webkit-scrollbar-track]:bg-transparent',
          )}
        >
          {thread.length === 0 && !showTyping ? (
            <p className="px-1 pt-6 text-center text-[13px] text-[color:var(--t3)]">
              Coach lines appear here as the lesson speaks. Ask if something
              doesn’t make sense.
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
          state={displayAvatarState}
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
              'bg-[color:var(--s1)] py-3 px-4 text-sm text-[color:var(--t1)]',
              'placeholder:text-[color:var(--t3)]',
              'focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
              'disabled:opacity-60',
            )}
          />
        </div>
      </form>
    </aside>
  );
}
