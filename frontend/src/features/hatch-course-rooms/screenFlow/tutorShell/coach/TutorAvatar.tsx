'use client';

/**
 * Tutor mascot — Rive state machine (idle / talking / correct / wrong).
 *
 * File: public/animations/tutor/salesnest.riv
 * Inputs on "State Machine 1": isTalking (bool), correct (trigger), wrong (trigger)
 *
 * Talking ↔ idle is driven by `isTalking` from avatar state. Prefer Loop on the
 * talking timeline in Rive so TTS gaps can drop to idle cleanly.
 *
 * Intentionally NO shared layoutId — avoids AnimatePresence mode="wait" stalls.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alignment,
  Fit,
  Layout,
  useRive,
} from '@rive-app/react-canvas';
import { cn } from '@/lib/utils';
import {
  TUTOR_RIVE_CORRECT_TRIGGER,
  TUTOR_RIVE_SRC,
  TUTOR_RIVE_STATE_MACHINE,
  TUTOR_RIVE_TALKING_HEARTBEAT_MS,
  TUTOR_RIVE_TALKING_INPUT,
  TUTOR_RIVE_WRONG_TRIGGER,
} from './tutorRiveConfig';
import styles from './TutorAvatar.module.css';

export type TutorAvatarState = 'idle' | 'talking' | 'correct' | 'wrong';
export type TutorAvatarSize = 'sm' | 'lg';

const fontApp = 'var(--font-app)';

const SIZE_PX: Record<TutorAvatarSize, number> = {
  lg: 196,
  sm: 148,
};

const REACTION_MS: Partial<Record<TutorAvatarState, number>> = {
  correct: 1600,
  wrong: 1600,
};

function resolveState(state: TutorAvatarState | 'celebrate' | undefined): TutorAvatarState {
  if (state === 'celebrate') return 'correct';
  if (state === 'talking' || state === 'correct' || state === 'wrong') return state;
  return 'idle';
}

function resolveSizePx(size: number | TutorAvatarSize | undefined): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size;
  if (size === 'sm' || size === 'lg') return SIZE_PX[size];
  return SIZE_PX.lg;
}

type SmInput = {
  name: string;
  value: number | boolean;
  fire: () => void;
};

type RiveLike = {
  play: (name?: string | string[]) => void;
  startRendering: () => void;
  stateMachineInputs: (name: string) => SmInput[] | undefined;
};

function findInput(rive: RiveLike | null, name: string): SmInput | null {
  if (!rive) return null;
  const inputs = rive.stateMachineInputs(TUTOR_RIVE_STATE_MACHINE);
  return inputs?.find((i) => i.name === name) ?? null;
}

export function TutorAvatar({
  state = 'idle',
  size = 'lg',
  reactionKey = 0,
  onCelebrateComplete,
  onReactionComplete,
  onClick,
  className,
  title,
  'aria-label': ariaLabel = 'Open tutor chat',
}: {
  state?: TutorAvatarState | 'celebrate';
  size?: number | TutorAvatarSize;
  /** Increment to re-fire correct/wrong triggers while state stays the same. */
  reactionKey?: number;
  onCelebrateComplete?: () => void;
  onReactionComplete?: () => void;
  onClick?: () => void;
  className?: string;
  title?: string;
  'aria-label'?: string;
}) {
  const resolved = resolveState(state);
  const px = resolveSizePx(size);
  const isReaction = resolved === 'correct' || resolved === 'wrong';
  const onDone = onReactionComplete ?? onCelebrateComplete;

  const [riveReady, setRiveReady] = useState(false);
  const lastTriggerRef = useRef<{ kind: 'correct' | 'wrong'; key: number } | null>(
    null,
  );
  const wantTalkingRef = useRef(resolved === 'talking');
  wantTalkingRef.current = resolved === 'talking';

  const riveParams = useMemo(
    () => ({
      src: TUTOR_RIVE_SRC,
      stateMachines: [TUTOR_RIVE_STATE_MACHINE] as string[],
      autoplay: true,
      layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
      onLoad: () => setRiveReady(true),
      onLoadError: (err: unknown) => {
        console.error('[TutorAvatar/Rive] onLoadError', TUTOR_RIVE_SRC, err);
        setRiveReady(false);
      },
    }),
    [],
  );

  const { rive, RiveComponent } = useRive(riveParams, {
    shouldUseIntersectionObserver: false,
    // Offscreen renderer has caused missed reaction visuals; keep on-screen.
    useOffscreenRenderer: false,
  });

  useEffect(() => {
    if (!rive || !riveReady) return;
    rive.startRendering();
    rive.play(TUTOR_RIVE_STATE_MACHINE);
  }, [rive, riveReady]);

  // Drive SM inputs from avatar state (after async .riv load).
  useEffect(() => {
    if (!rive || !riveReady) return;

    const talking = findInput(rive as RiveLike, TUTOR_RIVE_TALKING_INPUT);
    const correct = findInput(rive as RiveLike, TUTOR_RIVE_CORRECT_TRIGGER);
    const wrong = findInput(rive as RiveLike, TUTOR_RIVE_WRONG_TRIGGER);

    if (resolved === 'correct' || resolved === 'wrong') {
      const kind = resolved;
      const trigger = kind === 'correct' ? correct : wrong;
      const already =
        lastTriggerRef.current?.kind === kind &&
        lastTriggerRef.current.key === reactionKey;
      if (already || !trigger) {
        if (talking) talking.value = false;
        return;
      }

      // Triggers are ignored while isTalking stays true in the .riv SM —
      // force a clean falling edge, then fire after a short settle.
      if (talking) talking.value = false;
      let cancelled = false;
      let timeoutId = 0;
      const pendingRafs: number[] = [];

      const fire = () => {
        if (cancelled) return;
        const t = findInput(rive as RiveLike, TUTOR_RIVE_TALKING_INPUT);
        const trig = findInput(
          rive as RiveLike,
          kind === 'correct'
            ? TUTOR_RIVE_CORRECT_TRIGGER
            : TUTOR_RIVE_WRONG_TRIGGER,
        );
        if (t) t.value = false;
        if (!trig) return;
        // Do NOT call rive.play(stateMachine) here — that restarts from Entry
        // and can kill the correct/wrong clip (especially if SM exits via Any State).
        trig.fire();
        lastTriggerRef.current = { kind, key: reactionKey };
        rive.startRendering();
        if (process.env.NODE_ENV === 'development') {
          console.log('[TutorAvatar] fired Rive trigger', kind, {
            reactionKey,
          });
        }
      };

      // Settle in idle (isTalking false) before the trigger — SM only
      // transitions idle → correct/wrong in the current .riv graph.
      const outer = requestAnimationFrame(() => {
        const inner = requestAnimationFrame(() => {
          if (cancelled) return;
          if (talking) talking.value = false;
          timeoutId = window.setTimeout(fire, 120);
        });
        pendingRafs.push(inner);
      });
      pendingRafs.push(outer);

      return () => {
        cancelled = true;
        for (const id of pendingRafs) cancelAnimationFrame(id);
        if (timeoutId) window.clearTimeout(timeoutId);
      };
    }

    lastTriggerRef.current = null;
    if (talking) {
      // Clean boolean edge for idle ↔ talking in the SM.
      if (resolved === 'talking') {
        if (talking.value !== true) talking.value = true;
      } else {
        if (talking.value !== false) talking.value = false;
      }
    }
  }, [rive, riveReady, resolved, reactionKey]);

  /**
   * Optional keep-alive if the .riv talking clip is still a one-shot
   * (TUTOR_RIVE_TALKING_HEARTBEAT_MS > 0). Prefer Loop on talking in the editor
   * so idle ↔ talking is driven only by the isTalking boolean.
   */
  useEffect(() => {
    if (!rive || !riveReady) return;
    if (resolved !== 'talking') return;
    if (TUTOR_RIVE_TALKING_HEARTBEAT_MS <= 0) return;

    const stillWant = () => wantTalkingRef.current;
    let cancelled = false;
    const pendingRafs: number[] = [];

    const restartTalking = () => {
      if (cancelled || !stillWant()) return;
      const talking = findInput(rive as RiveLike, TUTOR_RIVE_TALKING_INPUT);
      if (!talking) return;
      talking.value = false;
      const outer = requestAnimationFrame(() => {
        const inner = requestAnimationFrame(() => {
          if (cancelled || !stillWant()) return;
          talking.value = true;
          rive.startRendering();
        });
        pendingRafs.push(inner);
      });
      pendingRafs.push(outer);
    };

    const firstKick = window.setTimeout(restartTalking, TUTOR_RIVE_TALKING_HEARTBEAT_MS);
    const heartbeat = window.setInterval(restartTalking, TUTOR_RIVE_TALKING_HEARTBEAT_MS);

    return () => {
      cancelled = true;
      for (const id of pendingRafs) cancelAnimationFrame(id);
      window.clearInterval(heartbeat);
      window.clearTimeout(firstKick);
      const talking = findInput(rive as RiveLike, TUTOR_RIVE_TALKING_INPUT);
      if (talking && !wantTalkingRef.current) talking.value = false;
    };
  }, [rive, riveReady, resolved]);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    if (!isReaction) return;
    const ms = REACTION_MS[resolved] ?? 1400;
    const t = window.setTimeout(() => onDoneRef.current?.(), ms);
    return () => window.clearTimeout(t);
    // reactionKey restarts the hold window on repeat wrong/correct fires
  }, [resolved, isReaction, reactionKey]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      data-tutor-avatar-state={resolved}
      className={cn(styles.root, className)}
      style={{
        fontFamily: fontApp,
        width: px,
        height: Math.round(px * 1.08),
      }}
    >
      <RiveComponent className={styles.rive} />
    </button>
  );
}
