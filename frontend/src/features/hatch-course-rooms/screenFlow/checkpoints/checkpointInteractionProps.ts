/**
 * Shared props for full-screen checkpoints vs embedded question-player mode.
 */

import type { CheckpointQuestionResult } from './checkpointQuestionContract';

export type CheckpointChromeMode = 'screen' | 'embedded';

export type CheckpointInteractionProps = {
  /** screen = CheckpointShell (default). embedded = no shell/coach/XP. */
  mode?: CheckpointChromeMode;
  /**
   * Embedded / Feature-1 path: fired on a wrong attempt with explanation + nudge.
   * Full-screen path may omit this and keep in-shell retry.
   */
  onIncorrect?: (result: CheckpointQuestionResult) => void;
  /**
   * Optional teaching copy for wrong→explain (Feature 1 variants).
   * Full-screen content often omits this; predict-reveal can fall back to `reveal`.
   */
  explanation?: string;
};
