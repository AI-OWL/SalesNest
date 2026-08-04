'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';
import { splitCheckpointTitle } from './checkpointUi';

const fontApp = 'var(--font-app)';

export type CheckpointShellStatus = 'idle' | 'wrong' | 'correct' | 'done';

/**
 * Shared chrome for universal checkpoints:
 * - open layout (no bordered blue card)
 * - title strip + retry / success copy
 * - XP award once when status becomes correct|done
 */
export function CheckpointShell({
  title,
  children,
  status = 'idle',
  nudge = null,
  successMessage = null,
  moduleId,
  className,
}: {
  title: string;
  children: ReactNode;
  status?: CheckpointShellStatus;
  nudge?: string | null;
  successMessage?: string | null;
  moduleId?: string;
  className?: string;
}) {
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);
  const awardedRef = useRef(false);
  const { eyebrow, heading } = splitCheckpointTitle(title);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    if (awardedRef.current) return;
    if (status !== 'correct' && status !== 'done') return;
    awardedRef.current = true;
    awardCheckpointXp();
  }, [status, awardCheckpointXp]);

  const succeeded = status === 'correct' || status === 'done';

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-2xl px-4 py-10 sm:px-8 sm:py-12',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-checkpoint="universal"
    >
      <header className="mb-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-[1.4rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.65rem]">
          {heading}
        </h2>
        <div
          className="mt-5 h-px w-14 bg-[color:color-mix(in_oklab,var(--t2)_35%,transparent)]"
          aria-hidden
        />
      </header>

      <div>{children}</div>

      {status === 'wrong' && nudge ? (
        <p className="mt-6 text-sm leading-relaxed text-[color:var(--a)]">{nudge}</p>
      ) : null}

      {succeeded ? (
        <div className="mt-8 border-t border-[color:var(--line2)] pt-6">
          {successMessage ? (
            <p className="text-sm font-medium leading-snug text-[color:var(--t1)]">
              {successMessage}
            </p>
          ) : null}
          <p className={cn('text-xs text-[color:var(--t2)]', successMessage && 'mt-1')}>
            Continue when you&apos;re ready.
          </p>
        </div>
      ) : null}
    </div>
  );
}
