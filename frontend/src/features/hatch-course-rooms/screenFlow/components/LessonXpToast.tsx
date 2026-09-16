'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';

function signed(n: number) {
  return n > 0 ? `+${n}` : `${n}`;
}

export function LessonXpToast() {
  const toast = useTutorSessionXpStore((s) => s.toast);
  const clearToast = useTutorSessionXpStore((s) => s.clearToast);
  const miss = toast?.kind === 'miss';
  const combo = toast?.kind === 'combo';

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => clearToast(), 1600);
    return () => window.clearTimeout(id);
  }, [toast, clearToast]);

  const scoreDelta = toast?.scoreDelta ?? 0;
  const xpDelta = toast?.xpDelta ?? 0;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4 sm:top-[4.5rem]">
      <AnimatePresence mode="wait">
        {toast ? (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -28, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 520, damping: 22, mass: 0.7 }}
            className="flex flex-col items-center gap-1.5"
          >
            {combo ? (
              <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[color:var(--a)]">
                Combo
              </span>
            ) : null}

            <div className="flex items-center gap-2">
              {scoreDelta > 0 && !miss ? (
                <span
                  className={cn(
                    'inline-flex h-11 items-center gap-1.5 rounded-full px-4',
                    'bg-[color:color-mix(in_oklab,var(--g)_52%,#16352c)] text-white',
                    'shadow-[0_4px_0_0_color-mix(in_oklab,var(--g)_38%,#0c1f1a)]',
                  )}
                >
                  <span className="text-[17px] font-black tabular-nums leading-none">
                    {signed(scoreDelta)}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide opacity-90">
                    score
                  </span>
                </span>
              ) : null}

              {miss ? (
                <span className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[color:var(--r)] px-4 text-white shadow-[0_4px_0_0_color-mix(in_oklab,var(--r)_72%,black)]">
                  <span className="text-[17px] font-black tabular-nums leading-none">
                    {xpDelta !== 0 ? signed(xpDelta) : 'Miss'}
                  </span>
                  {xpDelta !== 0 ? (
                    <span className="text-[11px] font-bold uppercase tracking-wide opacity-90">
                      XP
                    </span>
                  ) : null}
                </span>
              ) : xpDelta !== 0 ? (
                <span className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[color:var(--a)] px-4 text-white shadow-[0_4px_0_0_color-mix(in_oklab,var(--a)_72%,black)]">
                  <span className="text-[17px] font-black tabular-nums leading-none">
                    {signed(xpDelta)}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide opacity-90">
                    XP
                  </span>
                </span>
              ) : toast.label ? (
                <span className="inline-flex h-11 items-center rounded-full bg-[color:color-mix(in_oklab,var(--g)_52%,#16352c)] px-4 text-[15px] font-extrabold text-white shadow-[0_4px_0_0_color-mix(in_oklab,var(--g)_38%,#0c1f1a)]">
                  {toast.label}
                </span>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
