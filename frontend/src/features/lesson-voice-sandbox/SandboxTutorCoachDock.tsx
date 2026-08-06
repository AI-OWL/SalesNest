'use client';

/**
 * Floating coach bubble + avatar (when tutor panel is closed).
 * Narration is owned by SandboxNarrationController so opening chat keeps voice on.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  TutorAvatar,
  type TutorAvatarState,
} from '@/features/hatch-course-rooms/screenFlow/tutorShell/coach';

const fontApp = 'var(--font-app)';

export function SandboxTutorCoachDock({
  beats,
  activeBeatIndex,
  speechError,
  onOpenChat,
  avatarState = 'idle',
  avatarReactionKey = 0,
  onCelebrateComplete,
}: {
  beats: string[];
  activeBeatIndex: number;
  speechError?: string | null;
  onOpenChat: () => void;
  avatarState?: TutorAvatarState;
  avatarReactionKey?: number;
  onCelebrateComplete?: () => void;
}) {
  const currentIndex =
    activeBeatIndex >= 0
      ? Math.min(activeBeatIndex, Math.max(beats.length - 1, 0))
      : 0;
  const current = beats.length > 0 ? beats[currentIndex] ?? null : null;

  return (
    <div
      className="pointer-events-none absolute bottom-5 left-4 z-30 flex max-w-[min(100%-2rem,28rem)] flex-col items-start gap-2 sm:left-6"
      style={{ fontFamily: fontApp }}
      data-sandbox-coach-dock
    >
      <div className="pointer-events-auto flex w-full min-w-0 flex-col items-start pl-1">
        <AnimatePresence mode="wait">
          {current ? (
            <motion.div
              key={`current-${currentIndex}-${current.slice(0, 24)}`}
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className={cn(
                'relative max-w-full rounded-2xl rounded-bl-md border border-[color:var(--bb)] bg-[color:var(--s1)]',
                'px-3.5 py-2.5 text-left text-[15px] font-medium leading-snug text-[color:var(--t1)]',
                'shadow-[0_10px_28px_hsl(var(--foreground)/0.14)]',
              )}
              role="status"
              aria-live="polite"
            >
              {current}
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

      <div className="pointer-events-auto">
        <TutorAvatar
          state={avatarState}
          reactionKey={avatarReactionKey}
          size="sm"
          onClick={onOpenChat}
          aria-label="Open tutor chat"
          onCelebrateComplete={onCelebrateComplete}
        />
      </div>
    </div>
  );
}
