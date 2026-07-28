'use client';

import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

export interface WhatsNextCheckpointProps {
  items: string[];
  label?: string;
  onComplete: () => void;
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
      onComplete();
    } else {
      setStatus('wrong');
    }
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--bb)] border-l-[3px] border-l-[color:var(--blue)]',
        'bg-[color:var(--bt)] p-4',
      )}
      style={{ fontFamily: fontApp }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
        Checkpoint
      </p>
      <p className="mt-1 text-sm font-medium text-[color:var(--t1)]">
        {label ? `${label} — ` : ''}What&apos;s the missing step?
      </p>

      <ol className="mt-3 space-y-1.5 text-sm text-[color:var(--t1)]">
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

      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            disabled={status === 'correct'}
            onClick={() => choose(option)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-medium transition-all',
              'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
              'enabled:active:scale-[0.98]',
              'disabled:cursor-default',
              picked === option &&
                status === 'correct' &&
                'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--t1)]',
              picked === option &&
                status === 'wrong' &&
                'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]',
              !(picked === option) &&
                'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              status === 'correct' && picked !== option && 'opacity-45',
            )}
          >
            {option}
          </button>
        ))}
      </div>

      {status === 'wrong' ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">Not that one — try again.</p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-2 text-sm text-[color:var(--blue)]">Nice — that&apos;s the missing beat.</p>
      ) : null}
    </div>
  );
}
