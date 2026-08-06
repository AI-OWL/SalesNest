'use client';

/**
 * Coach-texting beat transcript — Brilliant-style growing thread.
 * Current beat: full contrast. Earlier beats: muted grey.
 */

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

export function SandboxSpokenBeats({
  beats,
  visibleCount,
  activeBeatIndex,
  onAdvance,
  complete,
}: {
  beats: string[];
  visibleCount: number;
  activeBeatIndex: number;
  onAdvance?: () => void;
  complete?: boolean;
}) {
  if (!beats.length) return null;
  const shown = beats.slice(0, Math.max(visibleCount, 0));
  if (!shown.length) return null;

  const currentIndex = activeBeatIndex >= 0 ? activeBeatIndex : shown.length - 1;

  return (
    <div
      className="mt-10"
      style={{ fontFamily: fontApp }}
      data-sandbox-spoken-beats
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => {
          if (!complete) onAdvance?.();
        }}
        className={cn(
          'w-full max-w-[40rem] space-y-3 text-left',
          !complete && onAdvance && 'cursor-pointer',
          complete && 'cursor-default',
        )}
        aria-label={complete ? 'Coach transcript' : 'Tap to show next coach line'}
      >
        {shown.map((beat, i) => {
          const isCurrent = i === currentIndex;
          return (
            <motion.p
              key={`${i}-${beat.slice(0, 24)}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'text-[1.125rem] leading-relaxed transition-colors duration-300 sm:text-[1.2rem]',
                isCurrent
                  ? 'font-medium text-[color:var(--t1)]'
                  : 'text-[color:color-mix(in_oklab,var(--t2)_85%,var(--t3))]',
              )}
            >
              {beat}
            </motion.p>
          );
        })}
      </button>
      {!complete && shown.length > 0 && onAdvance ? (
        <p className="mt-3 text-[11px] text-[color:var(--t3)]">Tap for next</p>
      ) : null}
    </div>
  );
}
