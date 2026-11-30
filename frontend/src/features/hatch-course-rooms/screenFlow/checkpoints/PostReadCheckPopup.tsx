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
  showAdminFallbackWarning = false,
  moduleId,
  onPassed,
  attemptSeed = 0,
}: {
  open: boolean;
  session: PostReadCheck;
  fromPlaceholder?: boolean;
  showAdminFallbackWarning?: boolean;
  moduleId?: string;
  onPassed: () => void;
  /** Rematch nonce — rotates alternate question variants. */
  attemptSeed?: number;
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
          className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            key="prc-backdrop"
            className="absolute inset-0 sn-modal-blur-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />

          <motion.div
            key="prc-sheet"
            className={cn(
              'relative z-[1] flex w-full max-w-[var(--lesson-content-max,640px)] flex-col overflow-hidden',
              'max-h-[min(94vh,720px)]',
              'rounded-t-2xl border border-[color:var(--line2)] bg-[color:var(--bg)]',
              'shadow-[0_24px_48px_color-mix(in_oklab,black_22%,transparent)]',
              'sm:rounded-2xl',
            )}
            style={{ fontFamily: fontApp }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="shrink-0 px-6 pb-2 pt-8 sm:px-10 sm:pt-10 lg:px-12">
              <p
                id={titleId}
                className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]"
              >
                Check
              </p>
              <h2 className="mt-2 text-[1.65rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]">
                Quick check
              </h2>
              <p className="mt-2 text-sn-base font-normal leading-relaxed text-[color:var(--t2)]">
                Answer 3 questions to keep going.
              </p>
              {showAdminFallbackWarning ? (
                <p className="mt-3 text-sm text-[color:var(--a)]" role="status">
                  This read uses catalog fallback post-read checks — regenerate lesson content.
                </p>
              ) : null}
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8 sm:px-10 sm:pb-10 lg:px-12">
              <SequentialCheckpointSessionView
                key={`prc-session-${attemptSeed}`}
                session={session}
                showAdminFallbackWarning={showAdminFallbackWarning}
                onPassed={handlePassed}
                density="modal"
                attemptSeed={attemptSeed}
              />
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
