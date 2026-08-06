'use client';

/**
 * On-page micro-check when coach voice teases "Try this / apply"
 * but the next flow screen is not a checkpoint_* block (common on
 * older courses generated before checkpoints were in the flow).
 */

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
} from '../../checkpoints/checkpointUi';

const fontApp = 'var(--font-app)';

export function spokenClosingTeasesApply(beats: string[]): boolean {
  const last = (beats[beats.length - 1] || '').trim().toLowerCase();
  if (!last) return false;
  return /\b(try this|next up|put (it|that|this) to (work|use)|apply (this|it|that)|reflect|practice this|your turn to practice|time to practice)\b/.test(
    last,
  );
}

export function CoachApplyCheck({
  prompt,
  choices,
  onComplete,
  moduleId,
}: {
  prompt: string;
  choices: string[];
  onComplete: () => void;
  moduleId?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const doneRef = useRef(false);

  function choose(choice: string) {
    if (doneRef.current) return;
    doneRef.current = true;
    setPicked(choice);
    onComplete();
  }

  const options =
    choices.length >= 2
      ? choices.slice(0, 4)
      : ['Got it — I’ll use this', 'Need one more pass'];

  return (
    <div
      className="mt-10 border-t border-[color:var(--line2)] pt-8"
      style={{ fontFamily: fontApp }}
      data-coach-apply-check
      data-tutor-module-id={moduleId || undefined}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
        Quick check
      </p>
      <p className="mt-2 text-[1.05rem] font-medium leading-snug text-[color:var(--t1)]">
        {prompt}
      </p>
      <p className="mt-1.5 text-sm text-[color:var(--t2)]">Tap one to lock it in.</p>

      <div className="mt-5 flex flex-wrap gap-2.5">
        {options.map((choice) => {
          const selected = picked === choice;
          return (
            <motion.button
              key={choice}
              type="button"
              disabled={Boolean(picked)}
              onClick={() => choose(choice)}
              whileTap={picked ? undefined : { scale: 0.97 }}
              className={cn(
                cpChipBase,
                selected ? cpChipCorrect : cpChipIdle,
                picked && !selected && cpChipMuted,
              )}
            >
              {choice}
            </motion.button>
          );
        })}
      </div>

      {picked ? (
        <p className="mt-6 text-sm text-[color:var(--t2)]">Nice — continue when you’re ready.</p>
      ) : null}
    </div>
  );
}
