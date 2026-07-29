'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { CircleTheCategoryConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface CircleTheCategoryCheckpointProps {
  config: CircleTheCategoryConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

export function CircleTheCategoryCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: CircleTheCategoryCheckpointProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(cat: string) {
    if (doneRef.current) return;
    setPicked(cat);
    if (cat === config.correct) {
      setStatus('correct');
      doneRef.current = true;
      onComplete();
    } else {
      setStatus('wrong');
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Circle the category">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        Which category best fits this buyer line?
      </p>

      <blockquote
        className={cn(
          'mt-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3',
          'text-[15px] leading-relaxed text-[color:var(--t1)]',
        )}
      >
        “{config.buyerLine}”
      </blockquote>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.categories.map((cat) => (
          <button
            key={cat}
            type="button"
            disabled={status === 'correct'}
            onClick={() => choose(cat)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-medium transition-all',
              'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
              'enabled:active:scale-[0.98] disabled:cursor-default',
              picked === cat &&
                status === 'correct' &&
                'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
              picked === cat &&
                status === 'wrong' &&
                'border-[color:var(--ab)] bg-[color:var(--at)]',
              picked !== cat &&
                'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              status === 'correct' && picked !== cat && 'opacity-45',
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {status === 'wrong' ? (
        <p className="mt-3 text-sm text-[color:var(--a)]">Not that bucket — try again.</p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-3 text-sm text-[color:var(--blue)]">
          Right — that&apos;s a {config.correct.toLowerCase()} signal.
        </p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
