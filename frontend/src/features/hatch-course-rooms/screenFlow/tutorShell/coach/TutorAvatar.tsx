'use client';

/**
 * Tutor mascot — Rive state machine (idle / talking / correct / wrong).
 *
 * File: public/salesnest.riv
 * Inputs on "State Machine 1": isTalking (bool), correct (trigger), wrong (trigger)
 *
 * Talking keep-alive: the .riv talking clip is currently a one-shot (or exits on
 * Animation End). Until Loop is enabled in the Rive editor on `talking9x` and
 * the only exit to idle is `isTalking === false`, we pulse the boolean when the
 * SM leaves talking (or on a heartbeat) so mouth-move continues for full TTS.
 *
 * Intentionally NO shared layoutId — avoids AnimatePresence mode="wait" stalls.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alignment,
  EventType,
  Fit,
  Layout,
  useRive,
  type Event,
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
  lg: 176,
  sm: 128,
};

const REACTION_MS: Partial<Record<TutorAvatarState, number>> = {
  correct: 1400,
  wrong: 1400,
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
  on: (type: EventType, cb: (e: Event) => void) => void;
  off: (type: EventType, cb: (e: Event) => void) => void;
};

function findInput(rive: RiveLike | null, name: string): SmInput | null {
  if (!rive) return null;
  const inputs = rive.stateMachineInputs(TUTOR_RIVE_STATE_MACHINE);
  return inputs?.find((i) => i.name === name) ?? null;
}

function stateChangeNames(event: Event): string[] {
  const data = event.data;
  if (typeof data === 'string') return [data];
  if (Array.isArray(data) && data.every((x) => typeof x === 'string')) {
    return data as string[];
  }
  return [];
}

function looksLikeTalkingState(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('talk');
}

export function TutorAvatar({
  state = 'idle',
  size = 'lg',
  reactionKey = 0,
  onCelebrateComplete,
  onReactionComplete,
  onClick,
  className,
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
      // force a clean falling edge, then fire on the next frames.
      // Mark lastTrigger only after fire succeeds so Strict Mode cleanup
      // (which cancels the rAF) can retry on the second effect pass.
      if (talking) talking.value = false;
      let cancelled = false;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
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
          trig.fire();
          lastTriggerRef.current = { kind, key: reactionKey };
          rive.startRendering();
          rive.play(TUTOR_RIVE_STATE_MACHINE);
        });
      });
      return () => {
        cancelled = true;
      };
    }

    lastTriggerRef.current = null;
    if (talking) {
      talking.value = resolved === 'talking';
    }
  }, [rive, riveReady, resolved, reactionKey]);

  /**
   * Keep talking alive for the full narration window.
   * `talking9x` is a one-shot in the current .riv — it ends while TTS is still playing.
   * We restart via:
   * 1) StateChange when the SM leaves a talking state (Animation End → idle)
   * 2) Heartbeat while avatarState stays `talking` (covers freeze-on-last-frame)
   *
   * Proper fix in Rive editor: Loop on `talking9x`, exit to idle only when
   * isTalking == false — then set TUTOR_RIVE_TALKING_HEARTBEAT_MS = 0.
   */
  useEffect(() => {
    if (!rive || !riveReady) return;

    const stillWant = () => wantTalkingRef.current;
    let ignoreStateChanges = false;
    let ignoreTimer: number | undefined;
    let restarting = false;

    const restartTalking = () => {
      if (!stillWant() || restarting) return;
      const talking = findInput(rive as RiveLike, TUTOR_RIVE_TALKING_INPUT);
      if (!talking) return;

      restarting = true;
      ignoreStateChanges = true;
      if (ignoreTimer !== undefined) window.clearTimeout(ignoreTimer);

      // Rising edge re-enters the talking state / restarts the one-shot timeline.
      talking.value = false;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!stillWant()) {
            restarting = false;
            ignoreStateChanges = false;
            return;
          }
          talking.value = true;
          rive.startRendering();
          rive.play(TUTOR_RIVE_STATE_MACHINE);
          ignoreTimer = window.setTimeout(() => {
            ignoreStateChanges = false;
            restarting = false;
          }, 160);
        });
      });
    };

    const onStateChange = (event: Event) => {
      if (!stillWant() || ignoreStateChanges) return;
      const names = stateChangeNames(event);
      if (names.length === 0) return;
      const inTalking = names.some(looksLikeTalkingState);
      if (!inTalking) {
        restartTalking();
      }
    };

    rive.on(EventType.StateChange, onStateChange);

    let heartbeat: number | undefined;
    let firstKick: number | undefined;
    if (resolved === 'talking' && TUTOR_RIVE_TALKING_HEARTBEAT_MS > 0) {
      // First restart near clip end, then keep looping until narration ends.
      firstKick = window.setTimeout(restartTalking, TUTOR_RIVE_TALKING_HEARTBEAT_MS);
      heartbeat = window.setInterval(restartTalking, TUTOR_RIVE_TALKING_HEARTBEAT_MS);
    }

    return () => {
      rive.off(EventType.StateChange, onStateChange);
      if (heartbeat !== undefined) window.clearInterval(heartbeat);
      if (firstKick !== undefined) window.clearTimeout(firstKick);
      if (ignoreTimer !== undefined) window.clearTimeout(ignoreTimer);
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
      data-tutor-avatar-state={resolved}
      className={cn(styles.root, className)}
      style={{
        fontFamily: fontApp,
        width: px,
        height: Math.round(px * 1.375),
      }}
    >
      <RiveComponent className={styles.rive} />
    </button>
  );
}
