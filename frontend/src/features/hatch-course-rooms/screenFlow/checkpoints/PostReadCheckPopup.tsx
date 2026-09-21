'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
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
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            key="prc-backdrop"
            className="absolute inset-0 bg-[color:color-mix(in_oklab,black_48%,transparent)] backdrop-blur-md sm:backdrop-blur-lg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />

          <motion.div
            key="prc-sheet"
            className={cn(
              'relative z-[1] flex w-full max-w-[440px] flex-col overflow-hidden',
              'max-h-[min(94vh,680px)]',
              'rounded-t-[28px] bg-white',
              'shadow-[0_18px_50px_rgba(15,23,42,0.28)]',
              'sm:rounded-[28px]',
            )}
            style={{ fontFamily: fontApp }}
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 480, damping: 34, mass: 0.8 }}
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <div className="h-1 w-9 rounded-full bg-[#E5E7EB]" />
            </div>

            <header className="shrink-0 px-5 pb-3 pt-3 sm:px-6 sm:pt-5">
              <p
                id={titleId}
                className="text-[13px] font-extrabold uppercase tracking-[0.16em] text-[#58CC02]"
              >
                Check
              </p>
              <h2 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-[#3C3C3C]">
                Quick check
              </h2>
              <p className="mt-1 text-[15px] font-medium leading-snug text-[#777]">
                Answer 3 questions to keep going.
              </p>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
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
