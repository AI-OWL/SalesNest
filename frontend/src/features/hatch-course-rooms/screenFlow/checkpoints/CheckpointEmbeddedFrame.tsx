'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

/**
 * Minimal chrome for CheckpointQuestionPlayer — no title strip, coach, or XP.
 * Full-screen checkpoints keep using CheckpointShell.
 */
export function CheckpointEmbeddedFrame({
  children,
  status = 'idle',
  nudge = null,
  className,
}: {
  children: ReactNode;
  status?: 'idle' | 'wrong' | 'correct' | 'done';
  nudge?: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn('w-full', className)}
      style={{ fontFamily: fontApp }}
      data-checkpoint="embedded"
    >
      <div>{children}</div>
      {status === 'wrong' && nudge ? (
        <p
          className="mt-4 text-sm font-normal leading-relaxed text-[color:var(--r)]"
          role="status"
        >
          {nudge}
        </p>
      ) : null}
    </div>
  );
}
