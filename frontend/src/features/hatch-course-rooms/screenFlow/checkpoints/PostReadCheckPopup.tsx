'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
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

  function handlePassed() {
    if (!awardedRef.current) {
      awardedRef.current = true;
      awardCheckpointXp();
    }
    onPassed();
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            key="prc-backdrop"
            className="absolute inset-0 bg-[color:color-mix(in_oklab,black_40%,transparent)] backdrop-blur-md sm:backdrop-blur-lg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />

          <motion.div
            key="prc-sheet"
            className={cn(
              'relative z-[1] flex w-full max-w-lg flex-col',
              'max-h-[min(92vh,740px)]',
              'rounded-t-[1.75rem] border border-[color:var(--line2)]',
              'bg-[color:var(--bg)] shadow-[0_-8px_40px_rgba(0,0,0,0.18),0_24px_48px_rgba(0,0,0,0.14)]',
              'sm:rounded-[1.75rem]',
            )}
            style={{ fontFamily: fontApp }}
            initial={{ opacity: 0, y: 36, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
          >
            {/* Mobile grab affordance */}
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <div className="h-1 w-10 rounded-full bg-[color:var(--line2)]" />
            </div>

            <header className="shrink-0 px-5 pb-4 pt-3 sm:px-6 sm:pt-5">
              <div className="flex items-start gap-3.5">
                <div
                  className={cn(
                    'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl',
                    'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
                    'ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))]',
                  )}
                >
                  <Sparkles
                    className="size-4 text-[color:var(--blue)]"
                    strokeWidth={2.25}
                    aria-hidden
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    id={titleId}
                    className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]"
                  >
                    Comprehension check
                  </p>
                  <h2 className="mt-1 text-[1.15rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-xl">
                    Lock in what you just learned
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--t2)]">
                    Three quick checks — get each one right to continue.
                  </p>
                </div>
              </div>
            </header>

            <div
              className="mx-5 h-px bg-[color:var(--line2)] sm:mx-6"
              aria-hidden
            />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:pb-6">
              <SequentialCheckpointSessionView
                session={session}
                fromPlaceholder={fromPlaceholder}
                onPassed={handlePassed}
                density="modal"
              />
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
