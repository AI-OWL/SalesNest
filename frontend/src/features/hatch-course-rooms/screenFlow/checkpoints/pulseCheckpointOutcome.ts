/**
 * Force CoachPracticeChrome / CheckpointShell to see a real status transition
 * (repeat wrongs). Use setTimeout — not a microtask — so React commits `idle`
 * first; otherwise idle+next can batch and reactionKey never bumps.
 */
export function pulseCheckpointOutcome(
  setStatus: (status: 'idle' | 'wrong' | 'correct') => void,
  next: 'wrong' | 'correct',
) {
  setStatus('idle');
  window.setTimeout(() => setStatus(next), 0);
}
