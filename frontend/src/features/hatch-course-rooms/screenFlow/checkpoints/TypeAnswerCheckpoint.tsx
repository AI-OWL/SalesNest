'use client';

import { useRef, useState, type FormEvent } from 'react';
import { cn } from '@/lib/utils';
import type { TypeAnswerScreen } from './checkpointTypes';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import { gradeTypeAnswer } from './normalizeCheckpointAnswer';
import { cpSurface } from './checkpointUi';

export interface TypeAnswerCheckpointProps extends CheckpointInteractionProps {
  screen: TypeAnswerScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function TypeAnswerCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: TypeAnswerCheckpointProps) {
  const config = screen.payload;
  const accepted = Array.isArray(config.acceptedAnswers)
    ? config.acceptedAnswers.filter((a) => typeof a === 'string' && a.trim())
    : [];
  const maxLen =
    typeof config.maxLen === 'number' && config.maxLen > 0 ? Math.floor(config.maxLen) : 120;
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');

  if (!config.prompt || accepted.length < 1) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Type the answer"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing answer data.</p>
      </CheckpointChrome>
    );
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (doneRef.current) return;
    const ok = gradeTypeAnswer(value, accepted, config.keywords);
    if (ok) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      const nextNudge = pickCheckpointRetryNudge('typeAnswer');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
    }
  }

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Type the answer"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Nice — that matches the lesson language."
      coach={checkpointCoachProps(screen, variant, 'Type a short answer.')}
    >
      <p
        className={cn(
          'px-5 py-4 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]',
          cpSurface,
        )}
      >
        {config.prompt}
      </p>

      <form className="mt-5 space-y-3" onSubmit={submit}>
        <input
          type="text"
          value={value}
          maxLength={maxLen}
          disabled={status === 'correct'}
          onChange={(e) => {
            setValue(e.target.value.slice(0, maxLen));
            if (status === 'wrong') setStatus('idle');
          }}
          placeholder="Type your answer…"
          className={cn(
            'w-full rounded-lg bg-[color:var(--s2)] px-3 py-2.5 text-sm text-[color:var(--t1)]',
            'outline-none ring-1 ring-inset ring-[color:var(--line2)]',
            'placeholder:text-[color:var(--t3)]',
            'focus:ring-[color:var(--bb)]',
            status === 'wrong' && 'ring-[color:var(--r)]',
            status === 'correct' && 'ring-[color:var(--g)]',
          )}
          autoComplete="off"
          aria-label="Your answer"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-[color:var(--t3)]">
            {value.length}/{maxLen}
          </p>
          <button
            type="submit"
            disabled={status === 'correct' || !value.trim()}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-semibold',
              'bg-[color:var(--accent)] text-[color:var(--on-accent)]',
              'disabled:cursor-not-allowed disabled:opacity-40',
            )}
          >
            Check
          </button>
        </div>
      </form>
    </CheckpointChrome>
  );
}
