'use client';

/**
 * Right tutor panel — Brilliant-style (sandbox match):
 * voice beat history (old muted, present highlighted) + chat input.
 * Opening must not interrupt coach voice; sending a question may take over voice.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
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
import { chunkTutorChatSpeech } from './spokenBeats';
import { useTutorSpeechInput } from './useTutorSpeechInput';

const fontApp = 'var(--font-app)';
const LOG = '[tutor-chat]';

/** Right tutor column width — room for wrapped bubbles. */
export const COACH_PANEL_WIDTH = 400;

/** Pin the chat rail from the bottom of the lesson nav to the top of the footer. */
export const COACH_PANEL_RAIL_CLASS =
  'fixed z-[40] overflow-visible border-l bg-[color:var(--bg)] ' +
  'transition-[width] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;';

/** In-flow width slot so lesson content is not covered by the fixed panel. */
export const COACH_PANEL_PLACEHOLDER_CLASS =
  'shrink-0 self-stretch bg-[color:var(--bg)] ' +
  'transition-[width] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;';

export function coachPanelRailStyle(open: boolean): CSSProperties {
  return {
    width: open ? COACH_PANEL_WIDTH : 0,
    right: 'var(--hatch-coach-panel-right, 0px)',
    top: 'var(--hatch-coach-panel-top, 3.5rem)',
    bottom: 'var(--hatch-coach-panel-bottom, 4.25rem)',
  };
}
/** Left mirror pad when the panel is open — a bit less than the panel so center content can grow. */
export const COACH_CONTENT_MIRROR_PAD = 320;
/** Default centered lesson column width. */
export const COACH_CONTENT_MAX = 640;
/** Slightly wider lesson column while the left panel is open. */
export const COACH_CONTENT_MAX_OPEN = 704;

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
  /** Visible page body for SCREEN_METADATA / CURRENT_SCREEN_TEXT grounding. */
  screenText?: string;
  onClose: () => void;
  /** When false, panel is hidden — pause mic but keep chat + voice ownership. */
  open?: boolean;
  voiceBeats?: string[];
  activeBeatIndex?: number;
  avatarState?: TutorAvatarState;
  onCelebrateComplete?: () => void;
  /** Parent can sync talking state (e.g. practice chrome). */
  onAvatarStateChange?: (state: TutorAvatarState) => void;
  /**
   * When the learner asks a question, parent should suspend lesson TTS so the
   * reply can own the coach voice. Cleared on block reset, not when closing X.
   */
  onChatVoiceActive?: (active: boolean) => void;
  /** Latest tutor chat line for the closed dock bubble (not lesson beats). */
  onConversationPreview?: (text: string | null) => void;
  /** Reading pose while waiting for voice — checkpoints / quizzes / activities only. */
  readingWhileWaiting?: boolean;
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

function ChatMessageBubble({
  message,
  isLatest,
  stackedWithPrev,
}: {
  message: ChatMessage;
  isLatest: boolean;
  stackedWithPrev: boolean;
}) {
  const isUser = message.role === 'user';
  const isLatestTutor = isLatest && !isUser;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        isUser ? 'flex justify-end' : 'flex justify-start',
        stackedWithPrev ? 'mt-1' : 'mt-2.5 first:mt-0',
      )}
    >
      <div
        className={cn(
          'max-w-[88%] min-w-0 break-words px-3.5 py-2 text-sn-base leading-[1.5]',
          isUser
            ? cn(
                'rounded-[18px] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s2))]',
                'text-[color:var(--t1)]',
                stackedWithPrev ? 'rounded-tr-md' : 'rounded-br-md',
              )
            : cn(
                'rounded-[18px] rounded-bl-md',
                stackedWithPrev && 'rounded-tl-md',
                isLatestTutor
                  ? 'border border-[color:color-mix(in_oklab,var(--blue)_26%,var(--line2))] bg-[color:color-mix(in_oklab,var(--s1)_90%,var(--blue))] font-medium text-[color:var(--t1)] shadow-[0_6px_18px_hsl(var(--foreground)/0.08)]'
                  : 'border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]',
              ),
        )}
      >
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>
      </div>
    </motion.div>
  );
}

function TypingDots() {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-[18px] rounded-bl-md',
        'border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5',
      )}
      aria-label="Tutor is thinking"
      aria-live="polite"
    >
      <span className="text-sn-sm leading-none text-[color:var(--t3)]">Thinking</span>
      <span className="inline-flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--t3)] animate-pulse"
            style={{ animationDelay: `${i * 140}ms` }}
          />
        ))}
      </span>
    </div>
  );
}

export function CoachTranscriptPanel({
  resetKey,
  moduleId,
  blockId,
  sectionHeading,
  screenText,
  onClose,
  open = true,
  voiceBeats = [],
  activeBeatIndex = -1,
  avatarState = 'idle',
  onCelebrateComplete,
  onAvatarStateChange,
  onChatVoiceActive,
  onConversationPreview,
  readingWhileWaiting = false,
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
  const onConversationPreviewRef = useRef(onConversationPreview);
  onConversationPreviewRef.current = onConversationPreview;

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

  const waitPose: TutorAvatarState = readingWhileWaiting ? 'reading' : 'idle';
  /** Chat request in flight: thinking on read screens; reading on practice/quiz. */
  const generatingPose: TutorAvatarState = readingWhileWaiting ? 'reading' : 'thinking';

  const setTalking = useCallback((talking: boolean) => {
    setChatTalking(talking);
    onAvatarStateChangeRef.current?.(talking ? 'talking' : waitPose);
  }, [waitPose]);

  /** When true, keep listening after the tutor finishes speaking (voice conversation). */
  const voiceConvoRef = useRef(false);
  const [voiceConvoActive, setVoiceConvoActive] = useState(false);
  const resumeListenRef = useRef<(() => void) | null>(null);
  const submitQuestionRef = useRef<(text: string) => Promise<void>>(async () => undefined);

  const setVoiceConvo = useCallback((on: boolean) => {
    voiceConvoRef.current = on;
    setVoiceConvoActive(on);
  }, []);

  /**
   * Place one tutor line as its own bubble.
   * Only fills an empty placeholder id — never grows/overwrites existing text.
   */
  const placeTutorLine = useCallback(
    (text: string, emptyPlaceholderId?: string) => {
      const line = text.trim();
      if (!line) return;
      replaceMessages('tutor_line', (prev) => {
        if (emptyPlaceholderId) {
          const i = prev.findIndex((m) => m.id === emptyPlaceholderId);
          if (i >= 0 && !prev[i].text.trim()) {
            const copy = [...prev];
            copy[i] = { ...copy[i], text: line };
            return copy;
          }
        }
        // Always append a new bubble for later beats / when placeholder is gone.
        return [...prev, { id: nextMsgId(), role: 'tutor', text: line }];
      });
    },
    [replaceMessages, nextMsgId],
  );

  const setDockPreview = useCallback((text: string | null) => {
    onConversationPreviewRef.current?.(text);
  }, []);

  const speakReply = useCallback(
    (answer: string, firstMessageId?: string) => {
      const full = plainTeacherText(answer);
      // One sentence (or short chunk) per bubble — never accumulate into one message.
      const beats = chunkTutorChatSpeech(full);
      const lines = beats.length >= 1 ? beats : full ? [full] : [];

      if (!narrationEnabled || lines.length < 1) {
        setTalking(false);
        setTyping(false);
        if (lines.length <= 1) {
          placeTutorLine(lines[0] || full, firstMessageId);
        } else {
          lines.forEach((line, i) =>
            placeTutorLine(line, i === 0 ? firstMessageId : undefined),
          );
        }
        setDockPreview(lines[lines.length - 1] || full);
        if (voiceConvoRef.current) {
          window.setTimeout(() => resumeListenRef.current?.(), 200);
        }
        return;
      }

      unlockCoachAudio();
      stopCoachSpeech();
      const gen = ++chatSpeechGenRef.current;
      if (lines[0]) prefetchCoachBeat(lines[0]);
      if (lines[1]) prefetchCoachBeat(lines[1]);

      const shown = new Set<number>();
      const showBeat = (index: number) => {
        const line = lines[index];
        if (!line || shown.has(index)) return;
        shown.add(index);
        placeTutorLine(line, index === 0 ? firstMessageId : undefined);
        setDockPreview(line);
      };

      speakCoachBeats(lines, {
        onStart: (index) => {
          if (gen !== chatSpeechGenRef.current) return;
          setTyping(false);
          setTalking(true);
          showBeat(index);
          if (lines[index + 1]) prefetchCoachBeat(lines[index + 1]);
        },
        onProgress: (index) => {
          if (gen !== chatSpeechGenRef.current) return;
          setDockPreview(lines[index] ?? '');
        },
        onBeatEnd: (index, total) => {
          if (gen !== chatSpeechGenRef.current) return;
          if (total > 0 && index < total - 1) {
            setChatTalking(false);
            onAvatarStateChangeRef.current?.(waitPose);
            return;
          }
          setTalking(false);
        },
        onDone: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTyping(false);
          setChatTalking(false);
          onAvatarStateChangeRef.current?.('idle');
          lines.forEach((_, i) => showBeat(i));
          setDockPreview(lines[lines.length - 1] ?? full);
          if (voiceConvoRef.current) {
            window.setTimeout(() => resumeListenRef.current?.(), 280);
          }
        },
        onError: () => {
          if (gen !== chatSpeechGenRef.current) return;
          setTyping(false);
          setTalking(false);
          lines.forEach((_, i) => showBeat(i));
          setDockPreview(lines[lines.length - 1] ?? full);
          if (voiceConvoRef.current) {
            window.setTimeout(() => resumeListenRef.current?.(), 280);
          }
        },
      });
    },
    [narrationEnabled, setTalking, placeTutorLine, setDockPreview, waitPose],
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
    setVoiceConvo(false);
    setTalking(false);
    onChatVoiceActiveRef.current?.(false);
    onConversationPreviewRef.current?.(null);
    setDraft('');
    setBusy(false);
    setTyping(false);
    replaceMessages('screen_reset', []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: identity only
  }, [resetKey, moduleId, blockId, setVoiceConvo]);

  useEffect(() => {
    const mountId = mountIdRef.current;
    chatLog('panel.mount', { mount: mountId, resetKey });
    return () => {
      chatLog('panel.unmount', { mount: mountId, resetKey });
      requestGenRef.current += 1;
      chatSpeechGenRef.current += 1;
      // Do NOT clear chatOwnsVoice here — closing/remounting the panel must not
      // resume lesson narration mid-conversation. Block reset handles clear.
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, []);

  useEffect(() => {
    // preventScroll: focusing the docked input must not scroll the lesson shell.
    const t = window.setTimeout(
      () => inputRef.current?.focus({ preventScroll: true }),
      120,
    );
    return () => window.clearTimeout(t);
  }, [resetKey]);

  // Once the learner starts chatting, hide lesson voice beats so they don't
  // keep popping into the panel above the conversation ("Alright. Let's keep going.").
  const chatStarted = messages.some(
    (m) => m.role === 'user' || (m.role === 'tutor' && m.text.trim()),
  );

  const shownBeats =
    activeBeatIndex >= 0
      ? voiceBeats.slice(0, Math.min(activeBeatIndex + 1, voiceBeats.length))
      : [];

  const voiceMessages: ChatMessage[] = chatStarted
    ? []
    : shownBeats.map((text, i) => ({
        id: `voice-${resetKey}-${i}`,
        role: 'tutor' as const,
        text,
      }));

  const thread: ChatMessage[] = [...voiceMessages, ...messages];
  const showTyping = typing;

  const stickToBottomRef = useRef(true);

  const onThreadScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 56;
  }, []);

  const chatMessageCount = messages.length;
  const latestTutorLen =
    [...messages].reverse().find((m) => m.role === 'tutor')?.text.length ?? 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    // Keep pinned to the newest bubble so older lines scroll up.
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [thread.length, chatMessageCount, busy, typing, activeBeatIndex, latestTutorLen]);

  const submitQuestion = useCallback(
    async (raw: string) => {
      const text = raw.trim();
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
      const tutorId = nextMsgId();
      replaceMessages('preview_fallback', (prev) => [
        ...prev,
        { id: nextMsgId(), role: 'user', text },
        { id: tutorId, role: 'tutor', text: '' },
      ]);
      speakReply(fallback, tutorId);
      return;
    }

      setDraft('');
      setBusy(true);
      setTyping(true);
      replaceMessages('user_append', (prev) => [
        ...prev,
        { id: nextMsgId(), role: 'user', text },
      ]);

      // Coalesce consecutive tutor beat-bubbles so the API sees one reply turn.
      const priorChat: { role: 'user' | 'tutor'; text: string }[] = [];
      for (const m of messages) {
        if (!m.text.trim()) continue;
        const last = priorChat[priorChat.length - 1];
        if (last && last.role === 'tutor' && m.role === 'tutor') {
          last.text = `${last.text} ${m.text}`.trim();
        } else {
          priorChat.push({ role: m.role, text: m.text });
        }
      }

      const { data, error } = await readBlockTutorChat(
        mid,
        bid,
        text,
        recentLines,
        priorChat,
        {
          title: sectionHeading,
          text: screenText,
        },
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
      // Keep typing until the first spoken beat so text and voice appear together.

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
      const tutorId = nextMsgId();
      replaceMessages('tutor_append', (prev) => [
        ...prev,
        { id: tutorId, role: 'tutor', text: '' },
      ]);
      speakReply(answer, tutorId);
    },
    [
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
      sectionHeading,
      screenText,
    ],
  );

  submitQuestionRef.current = submitQuestion;

  const speech = useTutorSpeechInput({
    enabled: !busy && !typing,
    onInterim: (text) => setDraft(text),
    onFinal: (text) => {
      setDraft(text);
      void submitQuestionRef.current(text);
    },
  });

  const displayAvatarState: TutorAvatarState =
    avatarState === 'correct' || avatarState === 'wrong'
      ? avatarState
      : chatTalking
        ? 'talking'
        : typing || busy
          ? 'thinking'
          : avatarState;

  useEffect(() => {
    if (typing || busy) {
      onAvatarStateChangeRef.current?.(generatingPose);
    }
  }, [typing, busy, generatingPose]);

  resumeListenRef.current = () => {
    if (!voiceConvoRef.current || busy || typing) return;
    unlockCoachAudio();
    speech.start();
  };

  useEffect(() => {
    setVoiceConvo(false);
    speech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stop mic when lesson identity changes
  }, [resetKey, moduleId, blockId]);

  useEffect(() => {
    if (busy || typing || chatTalking) {
      speech.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stop only on busy/talk transitions
  }, [busy, typing, chatTalking]);

  useEffect(() => {
    return () => {
      setVoiceConvo(false);
      speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount cleanup
  }, []);

  const submit = useCallback(async () => {
    // Typed send ends voice conversation mode.
    setVoiceConvo(false);
    speech.stop();
    await submitQuestion(draft);
  }, [draft, submitQuestion, speech, setVoiceConvo]);

  const toggleVoice = useCallback(() => {
    if (!speech.supported) {
      speech.clearError();
      return;
    }
    if (speech.listening || voiceConvoActive) {
      setVoiceConvo(false);
      speech.stop();
      return;
    }
    unlockCoachAudio();
    stopCoachSpeech();
    onChatVoiceActiveRef.current?.(true);
    chatSpeechGenRef.current += 1;
    setTalking(false);
    setVoiceConvo(true);
    speech.clearError();
    speech.start();
  }, [speech, setTalking, voiceConvoActive, setVoiceConvo]);

  // Panel closed (X) — pause mic / voice convo, but keep chat + lesson TTS suspended.
  useEffect(() => {
    if (open) return;
    setVoiceConvo(false);
    speech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to open
  }, [open, setVoiceConvo]);

  const handleClose = useCallback(() => {
    setVoiceConvo(false);
    speech.stop();
    // Keep chatOwnsVoice true so lesson narration does not restart old beats.
    onClose();
  }, [onClose, speech, setVoiceConvo]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typingInField =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable);
      if (e.key === '/' && !typingInField) {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if ((e.key === 'v' || e.key === 'V') && !typingInField) {
        e.preventDefault();
        toggleVoice();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, toggleVoice]);

  return (
    <aside
      className="relative flex h-full min-h-0 flex-col overflow-visible bg-transparent"
      style={{ fontFamily: fontApp, width: COACH_PANEL_WIDTH }}
      aria-label="Tutor chat"
      data-tutor-chat-mount={mountIdRef.current}
    >
      <button
        type="button"
        onClick={handleClose}
        className={cn(
          'absolute right-2 top-2 z-20 flex h-8 w-8 items-center justify-center rounded-full',
          'text-[color:var(--t3)]',
          'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
        )}
        aria-label="Close tutor panel"
      >
        <X className="h-4 w-4" strokeWidth={2.25} />
      </button>

      <div className="relative min-h-0 flex-1 overflow-hidden pt-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-24 bg-gradient-to-b from-[color:var(--bg)] from-35% to-transparent"
        />
        <div
          ref={scrollRef}
          onScroll={onThreadScroll}
          className={cn(
            'flex h-full min-h-0 flex-col overflow-y-auto overflow-x-visible overscroll-contain',
            'px-3 pb-10 pt-2',
            'touch-pan-y [scrollbar-gutter:stable]',
            '[-webkit-mask-image:linear-gradient(to_bottom,transparent_0,black_4.5rem,black_100%)]',
            '[mask-image:linear-gradient(to_bottom,transparent_0,black_4.5rem,black_100%)]',
            '[&::-webkit-scrollbar]:w-1.5',
            '[&::-webkit-scrollbar-thumb]:rounded-full',
            '[&::-webkit-scrollbar-thumb]:bg-[color:color-mix(in_oklab,var(--t3)_45%,transparent)]',
            '[&::-webkit-scrollbar-track]:bg-transparent',
          )}
        >
          <div className="mt-auto flex flex-col pb-8">
            {thread.length === 0 && !showTyping ? (
              <p className="px-1 pb-1 text-sn-sm leading-relaxed text-[color:var(--t3)]">
                Ask me anything about this screen.
              </p>
            ) : null}
            {thread
              .filter((m) => m.role === 'user' || m.text.trim())
              .map((m, i, visible) => (
                <ChatMessageBubble
                  key={m.id}
                  message={m}
                  stackedWithPrev={i > 0 && visible[i - 1].role === m.role}
                  isLatest={i === visible.length - 1 && !showTyping}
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
      </div>

      <form
        className="relative flex shrink-0 flex-col overflow-visible pl-2 pr-0 pb-3 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="relative min-h-[152px]">
          <div className="absolute inset-x-0 bottom-3 z-0 pr-[5.25rem]">
            <div className="relative flex w-full min-w-0 items-center">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                disabled={busy || typing}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  speech.listening ? 'Listening…' : 'How can I help?'
                }
                aria-label={
                  sectionHeading
                    ? `Ask about ${sectionHeading}`
                    : 'Ask the tutor'
                }
                className={cn(
                  'min-w-0 w-full rounded-full border border-[color:var(--line2)]',
                  'bg-[color:var(--s1)] py-2.5 pl-11 pr-4 text-sm text-[color:var(--t1)]',
                  'placeholder:text-[color:var(--t3)]',
                  'focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
                  'disabled:opacity-60',
                  speech.listening && 'border-[color:var(--bb)]',
                )}
              />
              <button
                type="button"
                onClick={toggleVoice}
                disabled={busy || typing || !speech.supported}
                aria-pressed={speech.listening || voiceConvoActive}
                aria-label={
                  speech.listening || voiceConvoActive
                    ? 'Stop voice conversation'
                    : speech.supported
                      ? 'Talk to tutor'
                      : 'Voice input not supported in this browser'
                }
                title={
                  speech.supported
                    ? speech.listening || voiceConvoActive
                      ? 'Voice on — tap to stop'
                      : 'Talk to tutor'
                    : 'Voice input not supported here — type instead'
                }
                className={cn(
                  'absolute left-1 flex h-8 w-8 items-center justify-center rounded-full transition-colors',
                  speech.listening || voiceConvoActive
                    ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                  (busy || typing || !speech.supported) && 'opacity-50',
                )}
              >
                {speech.listening ? (
                  <Mic className="h-4 w-4 animate-pulse" />
                ) : speech.supported ? (
                  <Mic className="h-4 w-4" />
                ) : (
                  <MicOff className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
          <div
            className="absolute bottom-3 z-20 shrink-0"
            style={{ right: 'calc(-1 * var(--hatch-coach-panel-right, 0px))' }}
          >
            <TutorAvatar
              tight
              size={152}
              state={displayAvatarState}
              onCelebrateComplete={onCelebrateComplete}
              onClick={handleClose}
              aria-label="Close tutor panel"
            />
          </div>
        </div>
        {speech.error ? (
          <p className="mt-0.5 px-1 text-sn-xs leading-snug text-[color:hsl(var(--destructive))]">
            {speech.error}
          </p>
        ) : (
          <p className="mt-0.5 px-1 text-center text-sn-xs leading-snug text-[color:var(--t3)]">
            {speech.listening ? (
              <>Speak naturally. I&apos;ll answer out loud, then keep listening.</>
            ) : (
              <>
                to type{' '}
                <kbd className="mx-0.5 rounded border border-[color:var(--line2)] px-1 py-px font-sans text-sn-xs">
                  /
                </kbd>{' '}
                · for voice{' '}
                <kbd className="mx-0.5 rounded border border-[color:var(--line2)] px-1 py-px font-sans text-sn-xs">
                  v
                </kbd>
              </>
            )}
          </p>
        )}
      </form>
    </aside>
  );
}
