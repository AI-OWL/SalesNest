'use client';

/**
 * Compact right-side lesson chrome: sound settings + session XP.
 */

import { useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';
import { CoachSettingsPopover } from '../tutorShell/coach/CoachSettingsPopover';

function LessonXpBadge({ xp }: { xp: number }) {
  const prevXp = useRef(xp);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (xp > prevXp.current) {
      setPulse(true);
      const id = window.setTimeout(() => setPulse(false), 420);
      prevXp.current = xp;
      return () => window.clearTimeout(id);
    }
    prevXp.current = xp;
  }, [xp]);

  return (
    <motion.div
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-xs font-semibold transition-colors duration-300',
        pulse
          ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
      )}
      animate={pulse ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      aria-live="polite"
      aria-label={`${xp} experience points`}
    >
      <span
        className="relative flex h-6 w-6 items-center justify-center rounded-full"
        style={{
          background:
            'linear-gradient(145deg, color-mix(in oklab, var(--blue) 92%, white) 0%, var(--blue) 48%, color-mix(in oklab, var(--blue) 72%, black) 100%)',
          boxShadow:
            '0 2px 4px color-mix(in oklab, var(--blue) 45%, transparent), inset 0 1px 0 hsl(0 0% 100% / 0.45), inset 0 -1px 1px hsl(0 0% 0% / 0.22)',
        }}
        aria-hidden
      >
        <Zap
          className="relative z-[1] h-3.5 w-3.5 fill-white text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          strokeWidth={2.4}
        />
      </span>
      <span className="tabular-nums tracking-wide">
        <span className="font-bold text-[color:var(--t1)]">{xp}</span>
        <span className="ml-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          XP
        </span>
      </span>
    </motion.div>
  );
}

export function LessonTopActions({ moduleId }: { moduleId?: string }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const xp = useTutorSessionXpStore((s) => s.xp);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  return (
    <div className="flex items-center gap-2">
      <CoachSettingsPopover
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        align="right"
      />
      <LessonXpBadge xp={xp} />
    </div>
  );
}
