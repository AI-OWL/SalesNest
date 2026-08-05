'use client';

/**
 * Tutor avatar state machine for the coach dock + panel footer.
 *
 * States map 1:1 to Lottie JSON under ./assets/:
 * - idle → tutor-idle.json
 * - talking → tutor-talking.json
 * - celebrate → tutor-celebrate.json (correct / XP)
 * - wrong → tutor-wrong.json (shake on incorrect)
 *
 * Intentionally NO shared layoutId — avoids AnimatePresence mode="wait" stalls.
 */

import { useEffect } from 'react';
import Lottie from 'lottie-react';
import { cn } from '@/lib/utils';
import idleAnimation from './assets/tutor-idle.json';
import talkingAnimation from './assets/tutor-talking.json';
import celebrateAnimation from './assets/tutor-celebrate.json';
import wrongAnimation from './assets/tutor-wrong.json';

export type TutorAvatarState = 'idle' | 'talking' | 'celebrate' | 'wrong';
export type TutorAvatarSize = 'sm' | 'lg';

const fontApp = 'var(--font-app)';

const SIZE_CLASS: Record<TutorAvatarSize, string> = {
  lg: 'h-44 w-32',
  sm: 'h-32 w-24',
};

const ANIMATION_BY_STATE = {
  idle: idleAnimation,
  talking: talkingAnimation,
  celebrate: celebrateAnimation,
  wrong: wrongAnimation,
} as const;

/** One-shot reactions — fall back if Lottie never fires onComplete (empty asset). */
const REACTION_FALLBACK_MS: Partial<Record<TutorAvatarState, number>> = {
  celebrate: 1800,
  wrong: 1100,
};

export function TutorAvatar({
  state = 'idle',
  size = 'lg',
  onCelebrateComplete,
  onClick,
  className,
  'aria-label': ariaLabel = 'Open tutor chat',
}: {
  state?: TutorAvatarState;
  size?: TutorAvatarSize;
  /** Fires when celebrate / wrong finishes → parent should set state back to idle. */
  onCelebrateComplete?: () => void;
  onClick?: () => void;
  className?: string;
  'aria-label'?: string;
}) {
  const isReaction = state === 'celebrate' || state === 'wrong';
  const loops = state === 'idle' || state === 'talking';

  useEffect(() => {
    if (!isReaction) return;
    const ms = REACTION_FALLBACK_MS[state] ?? 1200;
    const t = window.setTimeout(() => onCelebrateComplete?.(), ms);
    return () => window.clearTimeout(t);
  }, [state, isReaction, onCelebrateComplete]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      data-tutor-avatar-state={state}
      data-tutor-avatar-size={size}
      className={cn(
        'relative flex shrink-0 items-center justify-center bg-transparent',
        SIZE_CLASS[size],
        'transition-transform duration-200 hover:scale-[1.03]',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
      style={{ fontFamily: fontApp }}
    >
      <Lottie
        key={state}
        animationData={ANIMATION_BY_STATE[state]}
        loop={loops}
        autoplay
        onComplete={() => {
          if (isReaction) onCelebrateComplete?.();
        }}
        className="relative z-[1] h-full w-full"
      />
    </button>
  );
}
