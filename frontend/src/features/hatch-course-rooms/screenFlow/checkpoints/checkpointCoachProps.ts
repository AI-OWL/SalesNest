import type { Screen } from '../screenFlowTypes';
import { parentBlockIdOfScreen } from '../expandReadLessons';

/** Shared coach wiring props for CheckpointShell. */
export function checkpointCoachProps(
  screen: Pick<Screen, 'id' | 'type'> & { payload?: unknown },
  variant: 'learner' | 'admin' = 'learner',
  instruction?: string,
) {
  const payload =
    screen.payload && typeof screen.payload === 'object' && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : {};
  return {
    variant,
    blockId: parentBlockIdOfScreen(screen as Screen) ?? screen.id,
    blockType: screen.type,
    payload,
    ...(instruction ? { instruction } : {}),
  };
}
