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
}) {
  void _pulse;
  const currentIndex =
    activeBeatIndex >= 0
      ? Math.min(activeBeatIndex, Math.max(beats.length - 1, 0))
      : 0;
  const current = beats.length > 0 ? beats[currentIndex] ?? null : null;
  const display = current ? bubbleDisplayText(current) : null;

  return (
    <div
      className={cn(
        'flex max-w-full flex-col items-start gap-2',
        inLane
          ? 'pointer-events-auto w-full pb-1'
          : // Fixed above ActionBar (z-100, ~4.75rem) so tutor never sits under the footer
            'pointer-events-none fixed bottom-[calc(4.75rem+0.85rem+env(safe-area-inset-bottom,0px))] left-4 z-[110] max-w-[min(100%-2rem,18rem)] sm:left-6',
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
              key={`current-${currentIndex}-${display.slice(0, 24)}`}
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

      <div className={cn(!inLane && 'pointer-events-auto')}>
        <TutorAvatar
          state={avatarState}
          reactionKey={avatarReactionKey}
          onClick={onOpenChat}
          aria-label="Open tutor chat"
          onCelebrateComplete={onCelebrateComplete}
        />
      </div>
    </div>
  );
}
