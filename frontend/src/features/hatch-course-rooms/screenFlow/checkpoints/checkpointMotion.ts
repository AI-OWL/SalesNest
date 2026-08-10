/**
 * Checkpoint motion tokens — keep animations fast (150–400ms) for repeat use.
 */

export const CHECKPOINT_MOTION = {
  settleDuration: 0.28,
  settleScale: 1.05,
  revealPauseMs: 360,
  shakeDuration: 0.32,
  liftScale: 1.04,
} as const;

export const settleTransition = {
  duration: CHECKPOINT_MOTION.settleDuration,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const shakeTransition = {
  duration: CHECKPOINT_MOTION.shakeDuration,
  ease: 'easeInOut' as const,
};
