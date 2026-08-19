'use client';

/**
 * Closed tutor dock — Brilliant-style: mascot + chat/mic pill, beat bubble on the head.
 */

import { AnimatePresence } from 'framer-motion';
import { MessageCircle, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TutorAvatar, type TutorAvatarState } from './TutorAvatar';
import { TutorSpeechBubble } from './TutorSpeechBubble';

const fontApp = 'var(--font-app)';
const DOCK_AVATAR_PX = 168;

/** Soft display cap; full beat still spoken via TTS. */
function bubbleDisplayText(text: string, maxLen = 280): string {
  const t = text.trim();
  if (t.length <= maxLen) return t;
  const slice = t.slice(0, maxLen);
  const at = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf(','));
  const cut = at > 40 ? slice.slice(0, at) : slice;
  return `${cut.trim()}…`;
}

export function CoachDock({
  beats,
  activeBeatIndex,
  speechError,
  onOpenChat,
  inLane = false,
  pulse: _pulse = true,
  avatarState = 'idle',
  avatarReactionKey = 0,
  onCelebrateComplete,
  previewText = null,
}: {
  beats: string[];
  activeBeatIndex: number;
  speechError?: string | null;
  onOpenChat: () => void;
  inLane?: boolean;
  pulse?: boolean;
  avatarState?: TutorAvatarState;
  avatarReactionKey?: number;
  onCelebrateComplete?: () => void;
  previewText?: string | null;
  askHint?: string;
}) {
  void _pulse;
  const currentIndex =
    activeBeatIndex >= 0
      ? Math.min(activeBeatIndex, Math.max(beats.length - 1, 0))
      : -1;
  const hasChatPreview = Boolean(previewText && previewText.trim());
  const current = hasChatPreview
    ? previewText!.trim()
    : currentIndex >= 0 && beats.length > 0
      ? beats[currentIndex] ?? null
      : null;
  const display = current
    ? hasChatPreview
      ? current
      : bubbleDisplayText(current)
    : null;

  return (
    <div
      className={cn(
        'flex flex-col items-end gap-1.5',
        inLane
          ? 'pointer-events-auto w-full max-w-full pb-1'
          : 'pointer-events-none fixed right-0 z-[90] w-[min(22.5rem,calc(100vw-0.5rem))] sm:right-1',
      )}
      style={{
        fontFamily: fontApp,
        ...(!inLane
          ? {
              bottom: 'calc(var(--hatch-coach-panel-bottom, 4.25rem) + 12px)',
            }
          : {}),
      }}
      data-tutor-coach-dock
    >
      <AnimatePresence initial={false}>
        {display ? (
          <TutorSpeechBubble
            key={`current-${hasChatPreview ? 'chat' : currentIndex}-${display.slice(0, 24)}`}
            className={cn(!inLane && 'pointer-events-auto')}
          >
            <p
              className="whitespace-pre-wrap"
              role="status"
              aria-live="polite"
              title={current ?? undefined}
            >
              {display}
            </p>
            {speechError ? (
              <span className="mt-1.5 block text-[12px] font-normal text-red-500">
                {speechError}
              </span>
            ) : null}
          </TutorSpeechBubble>
        ) : null}
      </AnimatePresence>

      <div className={cn('flex items-center', !inLane && 'pointer-events-auto')}>
        <div
          className={cn(
            'relative z-10 -mr-8 mb-1 flex h-11 shrink-0 items-center rounded-full border border-[color:var(--line2)]',
            'bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] px-1.5 shadow-sm backdrop-blur-sm',
          )}
        >
          <button
            type="button"
            onClick={onOpenChat}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Open tutor chat"
            title="Chat"
          >
            <MessageCircle className="h-4 w-4" strokeWidth={2} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[color:var(--line2)]" aria-hidden />
          <button
            type="button"
            onClick={onOpenChat}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Talk to tutor"
            title="Voice"
          >
            <Mic className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        <TutorAvatar
          tight
          state={avatarState}
          size={DOCK_AVATAR_PX}
          reactionKey={avatarReactionKey}
          onClick={onOpenChat}
          aria-label="Open tutor chat"
          title="Open tutor chat"
          onCelebrateComplete={onCelebrateComplete}
        />
      </div>
    </div>
  );
}
