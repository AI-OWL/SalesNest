'use client';

import type { ReactNode } from 'react';
import { CheckpointEmbeddedFrame } from './CheckpointEmbeddedFrame';
import { CheckpointShell, type CheckpointShellStatus } from './CheckpointShell';
import type { CheckpointChromeMode } from './checkpointInteractionProps';

type ShellCoachBag = {
  variant?: 'learner' | 'admin';
  blockId?: string;
  blockType?: string;
  payload?: Record<string, unknown> | null;
  instruction?: string;
  reviewLocked?: boolean;
};

/**
 * Picks CheckpointShell vs compact embedded frame based on mode.
 */
export function CheckpointChrome({
  mode = 'screen',
  title,
  status = 'idle',
  nudge = null,
  successMessage,
  moduleId,
  showRetryHint = true,
  coach,
  children,
}: {
  mode?: CheckpointChromeMode;
  title: string;
  status?: CheckpointShellStatus;
  nudge?: string | null;
  successMessage?: string | null;
  moduleId?: string;
  showRetryHint?: boolean;
  coach?: ShellCoachBag;
  children: ReactNode;
}) {
  if (mode === 'embedded') {
    return (
      <CheckpointEmbeddedFrame status={status} nudge={showRetryHint ? nudge : null}>
        {children}
      </CheckpointEmbeddedFrame>
    );
  }

  return (
    <CheckpointShell
      title={title}
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage={successMessage}
      showRetryHint={showRetryHint}
      {...(coach ?? {})}
    >
      {children}
    </CheckpointShell>
  );
}
