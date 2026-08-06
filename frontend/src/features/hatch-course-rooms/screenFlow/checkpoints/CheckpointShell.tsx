'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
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
}) {
  void _successMessage;
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);
  const awardedRef = useRef(false);
  const [reactionKey, setReactionKey] = useState(0);
  const { eyebrow, heading } = splitCheckpointTitle(title);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    if (awardedRef.current) return;
    // Only celebrate XP on a real correct — not 'done' soft-complete or wrong.
    if (status !== 'correct') return;
    awardedRef.current = true;
    awardCheckpointXp();
  }, [status, awardCheckpointXp]);

  // Re-fire mascot triggers whenever status lands on wrong/correct/done.
  useEffect(() => {
    if (status === 'wrong' || status === 'correct' || status === 'done') {
      setReactionKey((k) => k + 1);
    }
  }, [status]);

  const body = (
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
      </header>

      <div>{children}</div>

      {status === 'wrong' && nudge ? (
        <p className="mt-6 text-sm leading-relaxed text-[color:var(--a)]">{nudge}</p>
      ) : null}
    </div>
  );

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
      reactionKey={reactionKey}
    >
      {body}
    </CoachPracticeChrome>
  );
}
