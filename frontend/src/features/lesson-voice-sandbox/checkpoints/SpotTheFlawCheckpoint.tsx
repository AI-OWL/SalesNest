'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { SpotTheFlawConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface SpotTheFlawCheckpointProps {
  config: SpotTheFlawConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

export function SpotTheFlawCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: SpotTheFlawCheckpointProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(index: number) {
    if (doneRef.current) return;
    setPicked(index);
    if (index === config.flawIndex) {
      setStatus('correct');
      doneRef.current = true;
      onComplete();
    } else {
      setStatus('wrong');
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Spot the flaw">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ?? 'Tap the line that quietly undercuts this response.'}
      </p>

      <div className="mt-4 space-y-2">
        {config.lines.map((line, i) => {
          const isPicked = picked === i;
          const isFlaw = i === config.flawIndex && status === 'correct';
          return (
            <button
              key={`${i}-${line.slice(0, 16)}`}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(i)}
              className={cn(
                'w-full rounded-lg border px-3 py-2.5 text-left text-sm leading-relaxed transition-all',
                'enabled:hover:border-[color:var(--bb)] enabled:active:scale-[0.99] disabled:cursor-default',
                isFlaw &&
                  'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
                isPicked &&
                  status === 'wrong' &&
                  'border-[color:var(--ab)] bg-[color:var(--at)]',
                !(isFlaw || (isPicked && status === 'wrong')) &&
                  'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
              )}
            >
              {line}
            </button>
          );
        })}
      </div>

      {status === 'wrong' ? (
        <p className="mt-3 text-sm text-[color:var(--a)]">Not that line — look for the subtle undercut.</p>
      ) : null}
      {status === 'correct' ? (
        <div className="mt-3 rounded-lg border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] px-3 py-2.5 text-sm text-[color:var(--t1)]">
          <p className="font-semibold text-[color:var(--blue)]">That&apos;s the flaw.</p>
          <p className="mt-1">{config.explanation}</p>
        </div>
      ) : null}
    </SandboxCheckpointShell>
  );
}
