/**
 * Rive tutor mascot wiring — names verified from `public/salesnest.riv`:
 * State Machine 1 inputs = wrong, correct, isTalking.
 * Animations: idle9x, talking9x.
 *
 * If talking freezes mid-narration again, set Loop on `talking9x` in the Rive
 * editor (exit to idle only when isTalking === false) and/or raise
 * TUTOR_RIVE_TALKING_HEARTBEAT_MS (e.g. 700) as a temporary keep-alive.
 */

/** Served from Next `public/` */
export const TUTOR_RIVE_SRC = '/salesnest.riv';

export const TUTOR_RIVE_STATE_MACHINE = 'State Machine 1';

/** Boolean — true while coach is narrating. */
export const TUTOR_RIVE_TALKING_INPUT = 'isTalking';

/** Trigger — fire on correct answer / XP celebrate. */
export const TUTOR_RIVE_CORRECT_TRIGGER = 'correct';

/** Trigger — fire on wrong answer. */
export const TUTOR_RIVE_WRONG_TRIGGER = 'wrong';

/**
 * Restart interval (ms) for one-shot talking while isTalking stays true.
 * 0 = rely on Loop in the .riv (preferred). Use ~700 only if the clip still freezes.
 */
export const TUTOR_RIVE_TALKING_HEARTBEAT_MS = 0;
