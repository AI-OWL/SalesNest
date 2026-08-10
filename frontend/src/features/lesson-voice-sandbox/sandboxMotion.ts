/**
 * Sandbox-only motion tokens — keep animations fast (150–400ms) for repeat use.
 */

export const SANDBOX_MOTION = {
  /** Beat after section text before checkpoint fades in */
  handoffDelay: 0.26,
  handoffDuration: 0.3,
  /** One-shot border/glow pulse after checkpoint appears */
  appearPulseDelay: 0.42,
  appearPulseDuration: 0.4,
  /** Correct tap: scale up then settle */
  settleDuration: 0.28,
  settleScale: 1.05,
  /** Wrong drag return wiggle */
  shakeDuration: 0.32,
  /** Drag lift */
  liftScale: 1.04,
  /** Pause before reveal copy (rate-your-gut / predict) */
  revealPauseMs: 360,
  /** Tutor typing dots before message */
  typingMs: 520,
  /** XP chip count-up */
  xpCountMs: 400,
} as const;

export const settleTransition = {
  duration: SANDBOX_MOTION.settleDuration,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const shakeTransition = {
  duration: SANDBOX_MOTION.shakeDuration,
  ease: 'easeInOut' as const,
};
