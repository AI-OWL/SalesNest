'use client';

import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
  cpChipWrong,
} from '../../checkpoints/checkpointUi';

const fontApp = 'var(--font-app)';

export interface WhatsNextCheckpointProps {
  items: string[];
  label?: string;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

/**
 * Tiny embedded "what's next" — show 2 of 3 steps, tap the missing one.
 * Reuses OrderTheFlow's sequence-check idea without the full drag UI.
 */
export function WhatsNextCheckpoint({
  items,
  label,
  onComplete,
  onOutcome,
  variant = 'learner',
}: WhatsNextCheckpointProps) {
  const sequence = useMemo(() => items.filter(Boolean).slice(0, 3), [items]);
  const missingIndex = sequence.length === 3 ? 1 : 0;
  const missing = sequence[missingIndex] ?? '';

  const options = useMemo(() => {
    if (!missing) return [];
    return [...sequence].sort((a, b) => a.localeCompare(b));
  }, [sequence, missing]);

  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const doneRef = useRef(false);

  if (variant === 'admin') {
    return null;
  }

  if (sequence.length < 2 || !missing) {
    return null;
  }

  function choose(option: string) {
    if (doneRef.current) return;
    setPicked(option);
    if (option === missing) {
      setStatus('correct');
      doneRef.current = true;
      onOutcome?.('correct');
      onComplete();
    } else {
      setStatus('wrong');
      onOutcome?.('wrong');
    }
  }

  return (
    <div className="border-t border-[color:var(--line2)] pt-6" style={{ fontFamily: fontApp }}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
        Checkpoint
      </p>
      <h3 className="mt-2 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
        What&apos;s next
      </h3>
      <p className="mt-2 text-sm text-[color:var(--t2)]">
        {label ? `${label} — ` : ''}What&apos;s the missing step?
      </p>

      <ol className="mt-4 space-y-2 text-sm text-[color:var(--t1)]">
        {sequence.map((step, i) => (
          <li key={`${step}-${i}`} className="flex gap-2">
            <span className="font-semibold text-[color:var(--t2)]">{i + 1}.</span>
            {i === missingIndex ? (
              <span className="italic text-[color:var(--t2)]">????</span>
            ) : (
              <span>{step}</span>
            )}
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap gap-2.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            disabled={status === 'correct'}
            onClick={() => choose(option)}
            className={cn(
              cpChipBase,
              'enabled:active:scale-[0.98]',
              picked === option && status === 'correct' && cpChipCorrect,
              picked === option && status === 'wrong' && cpChipWrong,
              !(picked === option) && cpChipIdle,
              status === 'correct' && picked !== option && cpChipMuted,
            )}
          >
            {option}
          </button>
        ))}
      </div>

      {status === 'wrong' ? (
        <p className="mt-3 text-sm text-[color:var(--r)]">Not that one. What would the buyer need next?</p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-4 text-sm text-[color:var(--t2)]">Nice — that&apos;s the missing beat.</p>
      ) : null}
    </div>
  );
}
