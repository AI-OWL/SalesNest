'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';
import { CoachPracticeChrome } from '../tutorShell/coach';
import { splitCheckpointTitle } from './checkpointUi';

const fontApp = 'var(--font-app)';

export type CheckpointShellStatus = 'idle' | 'wrong' | 'correct' | 'done';

/**
 * Shared chrome for universal checkpoints:
 * - open layout (no bordered blue card)
 * - title strip + retry nudge
 * - XP award once when status becomes correct|done
 * - coach framing + answer monitoring (learner)
 */
export function CheckpointShell({
  title,
  children,
  status = 'idle',
  nudge = null,
  successMessage: _successMessage = null,
  moduleId,
  className,
  variant = 'learner',
  blockId,
  blockType,
  payload,
  instruction,
  showRetryHint = true,
  reviewLocked = false,
}: {
  title: string;
  children: ReactNode;
  status?: CheckpointShellStatus;
  nudge?: string | null;
  /** Kept for call-site compat — end-of-checkpoint footer copy is not shown. */
  successMessage?: string | null;
  moduleId?: string;
  className?: string;
  variant?: 'learner' | 'admin';
  blockId?: string;
  blockType?: string;
  payload?: Record<string, unknown> | null;
  instruction?: string;
  /** When status is wrong, show “Not quite. Try again.” */
  showRetryHint?: boolean;
  reviewLocked?: boolean;
}) {
  void _successMessage;
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);
  const recordWrong = useTutorSessionXpStore((s) => s.recordWrong);
  const awardedRef = useRef(false);
  const prevStatusRef = useRef(status);
  const { eyebrow, heading } = splitCheckpointTitle(title);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    if (reviewLocked || awardedRef.current) return;
    if (status !== 'correct') return;
    awardedRef.current = true;
    awardCheckpointXp();
  }, [status, awardCheckpointXp, reviewLocked]);

  useEffect(() => {
    if (reviewLocked) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (status === 'wrong' && prev !== 'wrong') {
      recordWrong();
    }
  }, [status, recordWrong, reviewLocked]);

  const body = (
    <div
      className={cn(
        'mx-auto w-full max-w-[var(--lesson-content-max,640px)]',
        variant === 'admin'
          ? 'px-1 pt-1 pb-2 sm:px-2'
          : 'px-6 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24 pb-4',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-checkpoint="universal"
    >
      <header className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-[1.65rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]">
          {heading}
        </h2>
      </header>

      <div>{children}</div>

      {status === 'wrong' && showRetryHint !== false ? (
        <p
          className="mt-6 text-[15px] font-semibold leading-snug text-[color:var(--r)]"
          role="status"
        >
          Not quite. Try again.
          {nudge ? (
            <span className="mt-1.5 block text-sm font-normal leading-relaxed">{nudge}</span>
          ) : null}
        </p>
      ) : status === 'wrong' && nudge ? (
        <p className="mt-6 text-sm leading-relaxed text-[color:var(--r)]">{nudge}</p>
      ) : null}
    </div>
  );

  if (variant === 'admin') {
    return body;
  }

  return (
    <CoachPracticeChrome
      variant={variant}
      moduleId={moduleId}
      blockId={blockId}
      blockType={blockType}
      payload={payload}
      title={title}
      instruction={instruction}
      status={status}
    >
      {body}
    </CoachPracticeChrome>
  );
}
