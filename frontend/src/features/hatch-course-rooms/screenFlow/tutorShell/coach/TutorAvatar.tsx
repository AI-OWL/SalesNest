'use client';

/**
 * Tutor mascot — static expression swap.
 * Images live in public/tutor/.
 *
 * Intentionally NO shared layoutId — avoids AnimatePresence mode="wait" stalls.
 */

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import styles from './TutorAvatar.module.css';

export type TutorAvatarState =
  | 'idle'
  | 'talking'
  | 'correct'
  | 'wrong'
  | 'thinking'
  | 'reading';
export type TutorAvatarSize = 'sm' | 'lg';

const fontApp = 'var(--font-app)';

const SIZE_PX: Record<TutorAvatarSize, number> = {
  lg: 252,
  sm: 188,
};

/** Hold correct/wrong before calling onReactionComplete. */
const REACTION_MS: Partial<Record<TutorAvatarState, number>> = {
  correct: 2400,
  wrong: 2400,
};

const CROSSFADE_MS = 200;

const IMAGE_BY_STATE: Record<TutorAvatarState, string> = {
  idle: '/tutor/idle.png',
  talking: '/tutor/explaining.png',
  correct: '/tutor/happy_celebrate.png',
  wrong: '/tutor/sad.png',
  thinking: '/tutor/thinking.png',
  reading: '/tutor/reading.png',
};

function resolveState(state: TutorAvatarState | 'celebrate' | undefined): TutorAvatarState {
  if (state === 'celebrate') return 'correct';
  if (
    state === 'talking' ||
    state === 'correct' ||
    state === 'wrong' ||
    state === 'thinking' ||
    state === 'reading'
  ) {
    return state;
  }
  return 'idle';
}

function resolveSizePx(size: number | TutorAvatarSize | undefined): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size;
  if (size === 'sm' || size === 'lg') return SIZE_PX[size];
  return SIZE_PX.lg;
}

export function TutorAvatar({
  state = 'idle',
  size = 'lg',
  reactionKey = 0,
  onCelebrateComplete,
  onReactionComplete,
  onClick,
  className,
  tight = false,
  title,
  'aria-label': ariaLabel = 'Open tutor chat',
}: {
  state?: TutorAvatarState | 'celebrate';
  size?: number | TutorAvatarSize;
  /** Increment to re-run the correct/wrong hold while state stays the same. */
  reactionKey?: number;
  onCelebrateComplete?: () => void;
  onReactionComplete?: () => void;
  onClick?: () => void;
  className?: string;
  /** Crop still padding so the head sits at the top of the box. */
  tight?: boolean;
  title?: string;
  'aria-label'?: string;
}) {
  const resolved = resolveState(state);
  const px = resolveSizePx(size);
  const isReaction = resolved === 'correct' || resolved === 'wrong';
  const onDone = onReactionComplete ?? onCelebrateComplete;

  const [shown, setShown] = useState<TutorAvatarState>(resolved);
  const [outgoing, setOutgoing] = useState<TutorAvatarState | null>(null);

  useEffect(() => {
    if (resolved === shown) return;
    setOutgoing(shown);
    setShown(resolved);
    const t = window.setTimeout(() => setOutgoing(null), CROSSFADE_MS);
    return () => window.clearTimeout(t);
  }, [resolved, shown]);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    if (!isReaction) return;
    const ms = REACTION_MS[resolved] ?? 2400;
    const t = window.setTimeout(() => onDoneRef.current?.(), ms);
    return () => window.clearTimeout(t);
  }, [resolved, isReaction, reactionKey]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      data-tutor-avatar-state={resolved}
      className={cn(styles.root, tight && styles.tight, className)}
      style={{
        fontFamily: fontApp,
        width: px,
        height: px,
      }}
    >
      <span className={styles.stage} aria-hidden>
        {outgoing ? (
          // eslint-disable-next-line @next/next/no-img-element -- CSS crossfade of local public/tutor stills
          <img
            key={`out-${outgoing}`}
            src={IMAGE_BY_STATE[outgoing]}
            alt=""
            className={cn(styles.face, styles.faceOut)}
            draggable={false}
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- CSS crossfade of local public/tutor stills */}
        <img
          key={`in-${shown}`}
          src={IMAGE_BY_STATE[shown]}
          alt=""
          className={cn(styles.face, styles.faceIn)}
          draggable={false}
        />
      </span>
    </button>
  );
}
