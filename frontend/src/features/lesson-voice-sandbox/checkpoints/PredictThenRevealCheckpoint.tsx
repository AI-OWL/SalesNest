'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { PredictThenRevealConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

const fontApp = 'var(--font-app)';

export interface PredictThenRevealCheckpointProps {
  config: PredictThenRevealConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

export function PredictThenRevealCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: PredictThenRevealCheckpointProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(index: number) {
    if (doneRef.current) return;
    doneRef.current = true;
    setPicked(index);
    onComplete();
  }

  const revealed = picked != null;
  const correct = picked === config.correctIndex;

  return (
    <SandboxCheckpointShell title="Checkpoint · Predict then reveal">
      <p className="text-sm font-medium text-[color:var(--t1)]" style={{ fontFamily: fontApp }}>
        {config.question}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.options.map((option, i) => (
          <button
            key={option}
            type="button"
            disabled={revealed}
            onClick={() => choose(i)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-medium transition-all',
              'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
              'enabled:active:scale-[0.98] disabled:cursor-default',
              picked === i &&
                correct &&
                'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
              picked === i &&
                !correct &&
                'border-[color:var(--ab)] bg-[color:var(--at)]',
              picked !== i &&
                'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              revealed && picked !== i && 'opacity-45',
            )}
          >
            {option}
          </button>
        ))}
      </div>

      {revealed ? (
        <div
          className={cn(
            'mt-4 rounded-lg border px-3 py-3 text-sm leading-relaxed',
            correct
              ? 'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--t1)]'
              : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
          )}
        >
          <p className="font-semibold text-[color:var(--blue)]">
            {correct ? 'Right —' : 'Actually —'}
          </p>
          <p className="mt-1">{config.reveal}</p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[color:var(--t2)]">Make a guess — then we&apos;ll show the answer.</p>
      )}
    </SandboxCheckpointShell>
  );
}
