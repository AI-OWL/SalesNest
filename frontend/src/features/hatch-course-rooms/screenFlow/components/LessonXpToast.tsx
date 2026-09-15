'use client';

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';

export function LessonXpToast() {
  const toast = useTutorSessionXpStore((s) => s.toast);
  const clearToast = useTutorSessionXpStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => clearToast(), 900);
    return () => window.clearTimeout(id);
  }, [toast, clearToast]);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center sm:top-20">
      <AnimatePresence mode="wait">
        {toast ? (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={
              toast.kind === 'miss'
                ? 'rounded-full bg-[color:var(--r)] px-3 py-1.5 text-sm font-bold text-white shadow-md'
                : 'rounded-full bg-[#C9A227] px-3 py-1.5 text-sm font-bold text-[#1a1408] shadow-md'
            }
          >
            {toast.label}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
