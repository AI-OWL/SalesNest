import type { Screen } from './screenFlowTypes';

/** Quiz, checkpoints, and activities stay mounted so Back can show the locked answer. */
export function isKeepAlivePracticeScreen(screen: Screen | undefined): boolean {
  if (!screen) return false;
  const t = screen.type;
  if (t === 'quiz') return true;
  if (t.startsWith('checkpoint_')) return true;
  if (t.startsWith('activity_')) return true;
  if (t === 'note_icp_verify' || t === 'note_personality_adapt') return true;
  return false;
}
