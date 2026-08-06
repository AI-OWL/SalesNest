'use client';

/**
 * Sandbox settings popover — Narration + Pause pill toggles.
 */

import { useEffect, useId, useRef } from 'react';
import { Pause, Volume2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { SandboxPillToggle } from './SandboxPillToggle';

const fontApp = 'var(--font-app)';

export interface SandboxSettingsPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SandboxSettingsPopover({ open, onOpenChange }: SandboxSettingsPopoverProps) {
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
    <div ref={anchorRef} className="relative" style={{ fontFamily: fontApp }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={
          narrationPaused ? 'Lesson sound settings (paused)' : 'Lesson sound settings'
        }
        onClick={() => onOpenChange(!open)}
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
          open || narrationPaused
            ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
            : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
        )}
      >
        {narrationPaused ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={popoverId}
            role="dialog"
            aria-label="Sound settings"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn(
              'absolute left-0 top-[calc(100%+8px)] z-50 w-[min(16rem,calc(100vw-2rem))]',
              'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4',
              'shadow-[0_12px_32px_hsl(var(--foreground)/0.12)]',
            )}
          >
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
              Preferences
            </p>
            <div className="space-y-3">
              <SandboxPillToggle
                label="Narration"
                checked={narrationEnabled}
                onChange={(on) => {
                  setNarrationEnabled(on);
                  if (!on) setNarrationPaused(false);
                }}
              />
              <SandboxPillToggle
                label="Pause"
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
