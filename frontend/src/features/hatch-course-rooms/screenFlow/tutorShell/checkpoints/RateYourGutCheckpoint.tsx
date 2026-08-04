'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
} from '../../checkpoints/checkpointUi';

const fontApp = 'var(--font-app)';

export type GutChoice = 'not-sure' | 'pretty-sure';

export interface RateYourGutCheckpointProps {
  onComplete: (choice: GutChoice) => void;
  variant?: 'learner' | 'admin';
  /** Parent-controlled selection — keeps the tap UI visible after complete. */
  selected?: GutChoice | null;
}

/**
 * Before tips: ask how sure they'd stay composed, then parent reveals tips.
 * Stays mounted after the tap (disabled) so the checkpoint never "disappears".
 */
export function RateYourGutCheckpoint({
  onComplete,
  variant = 'learner',
  selected = null,
}: RateYourGutCheckpointProps) {
  const [choice, setChoice] = useState<GutChoice | null>(selected);
  const doneRef = useRef(selected != null);
  /** Avoid ghost-clicks from Continue on the previous screen landing on these buttons. */
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setChoice(selected);
    doneRef.current = selected != null;
  }, [selected]);

  useEffect(() => {
    const t = window.setTimeout(() => setArmed(true), 350);
    return () => window.clearTimeout(t);
  }, []);

  if (variant === 'admin') return null;

  function pick(next: GutChoice) {
    if (!armed || doneRef.current) return;
    doneRef.current = true;
    setChoice(next);
    onComplete(next);
  }

  const active = choice ?? selected;

  return (
    <div
      className="border-t border-[color:var(--line2)] pt-6"
      style={{ fontFamily: fontApp }}
      data-checkpoint="rate-your-gut"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
        Checkpoint
      </p>
      <h3 className="mt-2 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
        Rate your gut
      </h3>
      <p className="mt-2 text-sm text-[color:var(--t2)]">
        How sure are you you&apos;d stay composed here?
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {(
          [
            { id: 'not-sure' as const, label: 'Not sure' },
            { id: 'pretty-sure' as const, label: 'Pretty sure' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            disabled={active != null || !armed}
            onClick={() => pick(opt.id)}
            className={cn(
              cpChipBase,
              'enabled:active:scale-[0.98]',
              active === opt.id ? cpChipCorrect : cpChipIdle,
              active != null && active !== opt.id && cpChipMuted,
              !armed && active == null && 'opacity-60',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
