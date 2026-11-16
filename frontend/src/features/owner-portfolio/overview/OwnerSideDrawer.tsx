'use client';

import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Right-side owner drawer with dimmed + blurred backdrop.
 * Used for KPI breakdowns, store reports, and leaderboard reports.
 */
export function OwnerSideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  widthClassName = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  widthClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[120]" role="presentation">
          <motion.button
            type="button"
            aria-label="Close panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[6px]"
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'absolute inset-y-0 right-0 flex w-full flex-col overflow-hidden rounded-l-[14px]',
              'border-l border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              'shadow-[-16px_0_48px_rgba(15,23,42,0.14)] dark:shadow-[-16px_0_48px_rgba(0,0,0,0.45)]',
              widthClassName,
            )}
          >
            <header
              className={cn(
                'flex shrink-0 items-start justify-between gap-3 border-b border-[color:var(--line2)]',
                'bg-[color:var(--s1)] px-5 py-4 sm:px-6',
              )}
            >
              <div className="min-w-0 pr-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                  Detail
                </p>
                <h2 className="mt-1 text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {title}
                </h2>
                {subtitle ? (
                  <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t2)]">{subtitle}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-2 text-[color:var(--t2)] transition-colors hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                aria-label="Close"
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto bg-[color:var(--s2)]/25 px-5 py-5 sm:px-6 sm:py-6">
              {children}
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
