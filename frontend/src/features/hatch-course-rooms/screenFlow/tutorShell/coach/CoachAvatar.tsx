'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

/**
 * Dock / panel avatar.
 *
 * Intentionally NO shared `layoutId`: a layoutId + infinite pulse under a parent
 * AnimatePresence mode="wait" stalls the coach-shell exit so the next screen
 * (checkpoint / quiz / activity) never mounts.
 */
export function CoachAvatar({
  onClick,
  inPanel = false,
  className,
  'aria-label': ariaLabel = 'Open tutor chat',
  /** When false, skip the idle pulse (e.g. shell is about to unmount). */
  pulse = true,
}: {
  onClick: () => void;
  inPanel?: boolean;
  className?: string;
  'aria-label'?: string;
  pulse?: boolean;
}) {
  const allowPulse = pulse && !inPanel;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden',
        'h-14 w-14 rounded-2xl',
        'border border-[color:var(--bb)] bg-[color:var(--bt)]',
        'text-base font-bold text-[color:var(--blue)]',
        'shadow-[0_0_20px_color-mix(in_oklab,var(--blue)_35%,transparent),0_4px_16px_hsl(var(--foreground)/0.12)]',
        'transition-[background] duration-200',
        'hover:shadow-[0_0_28px_color-mix(in_oklab,var(--blue)_45%,transparent)]',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
      style={{ fontFamily: fontApp }}
      animate={
        allowPulse
          ? {
              scale: [1, 1.035, 1],
              boxShadow: [
                '0 0 20px color-mix(in oklab, var(--blue) 32%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
                '0 0 28px color-mix(in oklab, var(--blue) 48%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
                '0 0 20px color-mix(in oklab, var(--blue) 32%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
              ],
            }
          : { scale: 1 }
      }
      transition={
        allowPulse
          ? { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
          : { duration: 0.12 }
      }
      whileTap={{ scale: 0.96 }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_22%,transparent)] blur-md"
      />
      <span className="relative z-[1]">T</span>
    </motion.button>
  );
}

/** Panel footer avatar — no shared layoutId (see CoachAvatar). */
export function CoachAvatarFooter({
  onClick,
  className,
}: {
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('shrink-0', className)}>
      <div
        className={cn(
          'relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl',
          'border border-[color:var(--bb)] bg-[color:var(--bt)]',
          'text-base font-bold text-[color:var(--blue)]',
          'shadow-[0_0_20px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
        )}
        style={{ fontFamily: fontApp }}
        onClick={onClick}
        role={onClick ? 'button' : undefined}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_22%,transparent)] blur-md"
        />
        <span className="relative z-[1]">T</span>
      </div>
    </div>
  );
}
