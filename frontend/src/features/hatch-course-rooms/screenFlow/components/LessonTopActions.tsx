'use client';

/**
 * Compact right-side lesson chrome: settings, score, and session XP.
 */

import { useEffect, useRef, useState } from 'react';
import { Star, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';
import { useManagerWorkspaceLightThemeOnly } from '@/components/theme/AdminWorkspaceLightTheme';
import { useTutorSessionXpStore } from '../tutorShell/tutorSessionXp';
import { CoachSettingsPopover } from '../tutorShell/coach/CoachSettingsPopover';

function usePulseOnIncrease(value: number) {
  const prev = useRef(value);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (value > prev.current) {
      setPulse(true);
      const id = window.setTimeout(() => setPulse(false), 420);
      prev.current = value;
      return () => window.clearTimeout(id);
    }
    prev.current = value;
  }, [value]);

  return pulse;
}

function LessonScoreBadge({ score }: { score: number }) {
  const pulse = usePulseOnIncrease(score);

  return (
    <motion.div
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold tabular-nums',
        'text-[color:var(--t1)] transition-colors duration-300',
      )}
      animate={pulse ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      aria-live="polite"
      aria-label={`${score} score`}
    >
      <Star
        className={cn(
          'h-3.5 w-3.5 fill-[#5B8DEF] text-[#5B8DEF]',
          pulse && 'fill-[#7AA4F5] text-[#7AA4F5]',
        )}
        strokeWidth={2.2}
        aria-hidden
      />
      <span>{score}</span>
    </motion.div>
  );
}

function LessonXpBadge({ xp }: { xp: number }) {
  const prevXp = useRef(xp);
  const [pulse, setPulse] = useState<'up' | 'down' | false>(false);

  useEffect(() => {
    if (xp > prevXp.current) {
      setPulse('up');
      const id = window.setTimeout(() => setPulse(false), 420);
      prevXp.current = xp;
      return () => window.clearTimeout(id);
    }
    if (xp < prevXp.current) {
      setPulse('down');
      const id = window.setTimeout(() => setPulse(false), 420);
      prevXp.current = xp;
      return () => window.clearTimeout(id);
    }
    prevXp.current = xp;
  }, [xp]);

  return (
    <motion.div
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold tabular-nums',
        'text-[#C9A227] transition-colors duration-300',
        pulse === 'up' && 'text-[#E8C547]',
        pulse === 'down' && 'text-[color:var(--r)]',
      )}
      animate={pulse ? { scale: [1, 1.06, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      aria-live="polite"
      aria-label={`${xp} experience points`}
    >
      <Zap
        className={cn(
          'h-3.5 w-3.5 fill-[#FFD700] text-[#E6B800]',
          pulse === 'up' && 'fill-[#FFE44D] text-[#FFD700]',
          pulse === 'down' && 'fill-[color:var(--r)] text-[color:var(--r)]',
        )}
        strokeWidth={2.2}
        aria-hidden
      />
      <span>{xp}</span>
    </motion.div>
  );
}

export function LessonTopActions({ moduleId }: { moduleId?: string }) {
  const managerLightOnly = useManagerWorkspaceLightThemeOnly();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const xp = useTutorSessionXpStore((s) => s.xp);
  const score = useTutorSessionXpStore((s) => s.score);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  return (
    <div className="flex items-center gap-0.5">
      {!managerLightOnly ? (
        <ThemeToggleButton
          className="size-8 rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          iconClassName="size-4"
        />
      ) : null}
      <CoachSettingsPopover
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        align="right"
      />
      <LessonScoreBadge score={score} />
      <LessonXpBadge xp={xp} />
    </div>
  );
}
