'use client';

/**
 * Settings popover in the lesson top bar.
 * Hatch Coach on/off + pause current narration without turning coach off.
 */

import { useEffect, useId, useRef } from 'react';
import { Settings } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { CoachPillToggle } from './CoachPillToggle';

const fontApp = 'var(--font-app)';

export function CoachSettingsPopover({
  open,
  onOpenChange,
  align = 'left',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Popover edge alignment relative to the settings button. */
  align?: 'left' | 'right';
}) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const narrationPaused = useHatchLearnerPreferencesStore((s) => s.narrationPaused);
  const setNarrationEnabled = useHatchLearnerPreferencesStore((s) => s.setNarrationEnabled);
  const setNarrationPaused = useHatchLearnerPreferencesStore((s) => s.setNarrationPaused);

  useEffect(() => {
    if (!open) return;
    function onDocPointer(e: MouseEvent | TouchEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      onOpenChange(false);
    }
    document.addEventListener('mousedown', onDocPointer);
    document.addEventListener('touchstart', onDocPointer);
    return () => {
      document.removeEventListener('mousedown', onDocPointer);
      document.removeEventListener('touchstart', onDocPointer);
    };
  }, [open, onOpenChange]);

  return (
    <div
      ref={anchorRef}
      className="relative"
      style={{ fontFamily: fontApp }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label="Lesson settings"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenChange(!open);
        }}
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-md transition-colors',
          open
            ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
            : 'text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
        )}
      >
        <Settings className="h-4 w-4" aria-hidden />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={popoverId}
            role="dialog"
            aria-label="Lesson settings"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn(
              'absolute top-[calc(100%+8px)] z-50 w-[min(16rem,calc(100vw-2rem))]',
              align === 'right' ? 'right-0' : 'left-0',
              'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4',
              'shadow-[0_12px_32px_hsl(var(--foreground)/0.12)]',
            )}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
              Settings
            </p>
            <div className="space-y-3">
              <CoachPillToggle
                label="Hatch Coach"
                checked={narrationEnabled}
                onChange={(on) => {
                  setNarrationEnabled(on);
                  if (!on) setNarrationPaused(false);
                }}
              />
              <CoachPillToggle
                label="Pause narration"
                checked={narrationPaused}
                onChange={setNarrationPaused}
                disabled={!narrationEnabled}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
