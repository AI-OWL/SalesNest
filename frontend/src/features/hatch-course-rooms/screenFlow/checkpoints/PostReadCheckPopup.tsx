'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import type { PostReadCheck } from './checkpointQuestionContract';
import { SequentialCheckpointSessionView } from './SequentialCheckpointSessionView';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';

const fontApp = 'var(--font-app)';

/**
 * Modal post-read comprehension check (Feature 1).
 * XP is awarded once when the full 3-question session passes — not per question.
 */
export function PostReadCheckPopup({
  open,
  session,
  fromPlaceholder = false,
  moduleId,
  onPassed,
}: {
  open: boolean;
  session: PostReadCheck;
  fromPlaceholder?: boolean;
  moduleId?: string;
  onPassed: () => void;
}) {
  const titleId = useId();
  const awardedRef = useRef(false);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);

  useEffect(() => {
    if (!open) {
      awardedRef.current = false;
      return;
    }
    if (moduleId) ensureModule(moduleId);
  }, [open, moduleId, ensureModule]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  function handlePassed() {
    if (!awardedRef.current) {
      awardedRef.current = true;
      awardCheckpointXp();
    }
    onPassed();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="absolute inset-0 bg-[color:color-mix(in_oklab,black_45%,transparent)]" />
      <div
        className={cn(
          'relative z-[1] flex max-h-[min(92vh,720px)] w-full max-w-lg flex-col',
          'rounded-t-3xl border border-[color:var(--line2)] bg-[color:var(--bg)] shadow-xl',
          'sm:mx-4 sm:rounded-3xl',
        )}
        style={{ fontFamily: fontApp }}
      >
        <header className="shrink-0 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <p
            id={titleId}
            className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]"
          >
            Comprehension check
          </p>
          <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
            Lock in what you just learned
          </h2>
          <p className="mt-1 text-sm text-[color:var(--t2)]">
            Answer all three correctly to continue.
          </p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <SequentialCheckpointSessionView
            session={session}
            fromPlaceholder={fromPlaceholder}
            onPassed={handlePassed}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
