'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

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
      className={cn(
        'rounded-xl border border-[color:var(--bb)] border-l-[3px] border-l-[color:var(--blue)]',
        'bg-[color:var(--bt)] p-4',
      )}
      style={{ fontFamily: fontApp }}
      data-checkpoint="rate-your-gut"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
        Checkpoint · Rate your gut
      </p>
      <p className="mt-1 text-sm font-medium text-[color:var(--t1)]">
        How sure are you you&apos;d stay composed here?
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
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
              'rounded-full border px-4 py-2 text-sm font-medium transition-all',
              'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
              'enabled:active:scale-[0.98]',
              'disabled:cursor-default',
              active === opt.id
                ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              active != null && active !== opt.id && 'opacity-45',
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
