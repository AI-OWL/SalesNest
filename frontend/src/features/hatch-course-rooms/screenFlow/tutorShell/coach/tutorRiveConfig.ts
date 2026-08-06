/**
 * Rive tutor mascot wiring — `public/animations/tutor/salesnest.riv`
 * State Machine 1 inputs = wrong, correct, isTalking.
 *
 * Required SM graph:
 *   Entry → idle
 *   idle ↔ talking   (isTalking true / false) — Loop the talking timeline
 *   idle → correct   (trigger: correct)
 *   idle → wrong     (trigger: wrong)
 *   talking → correct / wrong (same triggers; recommended)
 *   correct → idle   (on Animation End)
 *   wrong → idle     (on Animation End)
 *
 * App drives isTalking from TTS: true while a beat is audible, false on beat
 * gaps, soft-pause, and when narration stops.
 */

/** Served from Next `public/animations/tutor/` */
export const TUTOR_RIVE_SRC = '/animations/tutor/salesnest.riv';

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
