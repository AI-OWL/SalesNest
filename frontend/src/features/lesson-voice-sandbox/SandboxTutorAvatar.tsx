'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

const AVATAR_LAYOUT_ID = 'sandbox-tutor-avatar';

export interface SandboxTutorAvatarProps {
  onClick: () => void;
  /** When true, avatar sits in the panel footer (no layout morph). */
  inPanel?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** Glowing tutor avatar — bottom-left only; morphs into panel footer when open. */
export function SandboxTutorAvatar({
  onClick,
  inPanel = false,
  className,
  'aria-label': ariaLabel = 'Open tutor chat',
}: SandboxTutorAvatarProps) {
  return (
    <motion.button
      type="button"
      layoutId={inPanel ? undefined : AVATAR_LAYOUT_ID}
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
        inPanel
          ? undefined
          : {
              scale: [1, 1.035, 1],
              boxShadow: [
                '0 0 20px color-mix(in oklab, var(--blue) 32%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
                '0 0 28px color-mix(in oklab, var(--blue) 48%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
                '0 0 20px color-mix(in oklab, var(--blue) 32%, transparent), 0 4px 16px hsl(var(--foreground) / 0.12)',
              ],
            }
      }
      transition={
        inPanel
          ? undefined
          : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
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

/** Footer avatar inside open panel — visually continuous with the floating trigger. */
export function SandboxTutorAvatarFooter({
  onClick,
  className,
}: {
  onClick?: () => void;
  className?: string;
}) {
  return (
    <motion.div
      layoutId={AVATAR_LAYOUT_ID}
      className={cn('shrink-0', className)}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
    >
      <div
        className={cn(
          'relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl',
          'border border-[color:var(--bb)] bg-[color:var(--bt)]',
          'text-base font-bold text-[color:var(--blue)]',
          'shadow-[0_0_20px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
        )}
        style={{ fontFamily: fontApp }}
        onClick={onClick}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_22%,transparent)] blur-md"
        />
        <span className="relative z-[1]">T</span>
      </div>
    </motion.div>
  );
}

/** Floating avatar — bottom-left of lesson area (above in-flow action bar). */
export function SandboxTutorAvatarButton({ onOpen }: { onOpen: () => void }) {
  return (
    <div
      className="pointer-events-none absolute bottom-5 left-4 z-30 sm:left-6"
      style={{ fontFamily: fontApp }}
    >
      <SandboxTutorAvatar
        onClick={onOpen}
        aria-label="Open tutor chat"
        className="pointer-events-auto"
      />
    </div>
  );
}
