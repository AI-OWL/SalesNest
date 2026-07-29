'use client';

/**
 * Sandbox-only tutor chat — left split panel with Brilliant-style message fade + pill input.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Loader2, Mic, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SandboxTutorAvatarFooter } from './SandboxTutorAvatar';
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
}

function messageFadeStyle(index: number, total: number): CSSProperties {
  if (total <= 1) return {};
  const distanceFromLatest = total - 1 - index;
  if (distanceFromLatest <= 0) return {};
  const opacity = Math.max(0.28, 1 - distanceFromLatest * 0.22);
  const blurPx = distanceFromLatest >= 2 ? Math.min(2 + distanceFromLatest * 0.6, 5) : 0;
  return {
    opacity,
    filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
    transform: distanceFromLatest >= 3 ? 'translateY(2px)' : undefined,
  };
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

  return (
    <div
      className={cn(
        'transition-[opacity,filter] duration-300 ease-out',
        isUser ? 'flex justify-end' : 'flex justify-start',
      )}
      style={isLatest ? undefined : messageFadeStyle(index, total)}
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
            : cn(
                'rounded-xl px-3 py-2',
                isLatestTutor
                  ? cn(
                      'border border-[color:var(--bb)] bg-[color:var(--s1)]',
                      'text-[color:var(--t1)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_12%,transparent)]',
                    )
                  : 'text-[color:color-mix(in_oklab,var(--t1)_70%,var(--t2))]',
              ),
        )}
      >
        <p className="whitespace-pre-wrap">{message.text}</p>
      </div>
    </div>
  );
}

export function SandboxTutorChatPanel({
  resetKey,
  sectionHeading,
  onClose,
}: SandboxTutorChatPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const msgIdRef = useRef(0);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const nextMsgId = useCallback(() => {
    msgIdRef.current += 1;
    return `msg-${msgIdRef.current}`;
  }, []);

  useEffect(() => {
    setDraft('');
    setBusy(false);
    setMessages([]);
  }, [resetKey]);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy) return;

    setDraft('');
    setBusy(true);
    setMessages((prev) => [...prev, { id: nextMsgId(), role: 'user', text }]);

    const answer = await sandboxMockTutorReply(text, { sectionHeading });
    setBusy(false);

    setMessages((prev) => [
      ...prev,
      { id: nextMsgId(), role: 'tutor', text: answer },
    ]);
  }, [draft, busy, sectionHeading, nextMsgId]);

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
          className="h-full space-y-2 overflow-y-auto px-3.5 pb-2 pt-1"
        >
          {messages.length === 0 && !busy ? (
            <p className="text-sm leading-relaxed text-[color:var(--t2)]">
              Ask anything about this lesson screen.
            </p>
          ) : null}
          {messages.map((m, i) => (
            <ChatMessageBubble
              key={m.id}
              message={m}
              index={i}
              total={messages.length}
              isLatest={i === messages.length - 1 && !busy}
            />
          ))}
          {busy ? (
            <div className="flex justify-start" aria-live="polite">
              <div className="flex items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1.5 text-sm text-[color:var(--t2)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking…
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <form
        className="flex shrink-0 items-center gap-2 bg-[color:var(--bg)] px-2.5 pb-2.5 pt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SandboxTutorAvatarFooter className="self-end" />

        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="How can I help?"
            className={cn(
              'w-full rounded-full border border-[color:var(--line2)]',
              'bg-[color:var(--s1)] py-2.5 pl-4 pr-10 text-sm text-[color:var(--t1)]',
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
