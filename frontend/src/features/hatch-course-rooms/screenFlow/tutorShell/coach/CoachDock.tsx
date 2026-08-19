'use client';

/**
 * Coach bubble + avatar for the reserved left lane (not overlaid on lesson text).
 * Narration is owned by CoachNarrationController so opening chat keeps voice on.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { TutorAvatar, type TutorAvatarState } from './TutorAvatar';

const fontApp = 'var(--font-app)';

/** Soft display cap so the bubble stays compact; full beat still spoken via TTS. */
function bubbleDisplayText(text: string, maxLen = 120): string {
  const t = text.trim();
  if (t.length <= maxLen) return t;
  // Prefer cutting at a word boundary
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
  /** When true, dock is laid out in a left column (not absolute over content). */
  inLane = false,
  /** @deprecated Pulse handled by TutorAvatar idle CSS; kept for call-site compat. */
  pulse: _pulse = true,
  avatarState = 'idle',
  avatarReactionKey = 0,
  onCelebrateComplete,
  /** Override bubble (e.g. latest chat reply). When set, ignores lesson beats. */
  previewText = null,
  askHint = 'Tap to ask',
}: {
  beats: string[];
  activeBeatIndex: number;
  speechError?: string | null;
  onOpenChat: () => void;
  inLane?: boolean;
  pulse?: boolean;
  avatarState?: TutorAvatarState;
  /** Bumped to re-fire Rive correct/wrong on repeat answers. */
  avatarReactionKey?: number;
  onCelebrateComplete?: () => void;
  previewText?: string | null;
  askHint?: string;
}) {
  void _pulse;
  const currentIndex =
    activeBeatIndex >= 0
      ? Math.min(activeBeatIndex, Math.max(beats.length - 1, 0))
      : 0;
  const hasChatPreview = Boolean(previewText && previewText.trim());
  const current = hasChatPreview
    ? previewText!.trim()
    : beats.length > 0
      ? beats[currentIndex] ?? null
      : null;
  // Chat spoken chunks are already short — show them in full. Lesson beats stay capped.
  const display = current
    ? hasChatPreview
      ? current
      : bubbleDisplayText(current)
    : null;
  const showAskHint =
    avatarState === 'idle' ||
    avatarState === 'talking' ||
    avatarState === 'reading';

  return (
    <div
      className={cn(
        'flex max-w-full flex-col items-start gap-1.5',
        inLane
          ? 'pointer-events-auto w-full pb-1'
          : // Clear ActionBar + “Tap to ask” under the feet
            'pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-3 z-[110] max-w-[min(100%-1.5rem,20rem)] sm:left-5',
      )}
      style={{ fontFamily: fontApp }}
      data-tutor-coach-dock
    >
      <div
        className={cn(
          'flex w-full min-w-0 flex-col items-start pl-1',
          !inLane && 'pointer-events-auto',
        )}
      >
        {/* No mode="wait" — nested wait + parent screen wait stalls coach unmount. */}
        <AnimatePresence initial={false}>
          {display ? (
            <motion.div
              key={`current-${hasChatPreview ? 'chat' : currentIndex}-${display.slice(0, 24)}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={cn(
                'relative max-w-[21rem] rounded-2xl rounded-bl-md border border-[color:var(--bb)] bg-[color:var(--s1)]',
                'px-3.5 py-2.5 text-left text-[14px] font-medium leading-snug text-[color:var(--t1)]',
                'shadow-[0_10px_28px_hsl(var(--foreground)/0.14)]',
              )}
              role="status"
              aria-live="polite"
              title={current ?? undefined}
            >
              {display}
              {speechError ? (
                <span className="mt-1.5 block text-[12px] font-normal text-red-500">
                  {speechError}
                </span>
              ) : null}
              <span
                aria-hidden
                className="absolute -bottom-1.5 left-5 h-3 w-3 rotate-45 border-b border-r border-[color:var(--bb)] bg-[color:var(--s1)]"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div
        className={cn(
          'relative flex flex-col items-center',
          !inLane && 'pointer-events-auto',
        )}
      >
        <TutorAvatar
          state={avatarState}
          size="lg"
          reactionKey={avatarReactionKey}
          onClick={onOpenChat}
          aria-label={askHint}
          title={askHint}
          onCelebrateComplete={onCelebrateComplete}
        />

        <AnimatePresence initial={false}>
          {showAskHint ? (
            <motion.button
              type="button"
              key="ask-hint"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 2 }}
              transition={{ duration: 0.2 }}
              onClick={onOpenChat}
              className={cn(
                'absolute bottom-2 left-6 z-[1]',
                'rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide',
                'bg-[color:color-mix(in_oklab,var(--bg)_72%,transparent)] text-[color:var(--t2)]',
                'transition-colors hover:text-[color:var(--blue)]',
              )}
            >
              {askHint}
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
