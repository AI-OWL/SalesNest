'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { FillBlankScreen } from './checkpointTypes';
import { prepareFillBlankSentence } from './fillBlankSentence';
import { CHECKPOINT_MOTION, settleTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
  cpChipWrong,
} from './checkpointUi';

const fontApp = 'var(--font-app)';

export interface FillInTheBlankCheckpointProps extends CheckpointInteractionProps {
  screen: FillBlankScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function FillInTheBlankCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: FillInTheBlankCheckpointProps) {
  const config = screen.payload;
  const options = Array.isArray(config?.options) ? config.options : [];
  const sentence = typeof config?.sentence === 'string' ? config.sentence : '';
  const correct = typeof config?.correct === 'string' ? config.correct : '';
  const { parts, answers } = useMemo(
    () => prepareFillBlankSentence(sentence, correct),
    [sentence, correct],
  );
  const blankCount = answers.length;

  const [filled, setFilled] = useState<(string | null)[]>(() => Array(blankCount).fill(null));
  const [activeBlank, setActiveBlank] = useState(0);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');

  if (!sentence || options.length < 2 || !correct) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Fill in the blank"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">
          This checkpoint is missing its sentence or options.
        </p>
      </CheckpointChrome>
    );
  }

  function choose(option: string) {
    if (doneRef.current) return;
    const idx = activeBlank;
    const next = filled.map((v, i) => (i === idx ? option : v));
    setFilled(next);
    const nextEmpty = next.findIndex((v, i) => i !== idx && v == null);
    if (nextEmpty >= 0) setActiveBlank(nextEmpty);

    const complete = next.every((v, i) => v === answers[i]);
    if (complete) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
      return;
    }
    if (next.every((v) => v != null)) {
      const nextNudge = pickCheckpointRetryNudge('tap');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
    } else {
      setStatus('idle');
      setNudge(null);
    }
  }

  const prompt =
    blankCount > 1
      ? 'Tap a blank, then tap the phrase that belongs there.'
      : 'Tap the phrase that belongs in the blank.';

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Fill in the blank"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Nice — that lands."
      coach={checkpointCoachProps(screen, variant, prompt)}
    >
      <p className="text-sm text-[color:var(--t2)]" style={{ fontFamily: fontApp }}>
        {prompt}
      </p>

      <p
        className="mt-5 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]"
        style={{ fontFamily: fontApp }}
      >
        {parts.map((chunk, i) => (
          <span key={`seg-${i}`}>
            {chunk}
            {i < blankCount ? (
              <button
                type="button"
                disabled={status === 'correct'}
                onClick={() => setActiveBlank(i)}
                className={cn(
                  'mx-1 inline-block min-w-[5.5rem] rounded-lg border px-2.5 py-0.5 text-center font-semibold align-baseline transition-colors duration-200',
                  status === 'correct' && cpChipCorrect,
                  status === 'wrong' && filled[i] && cpChipWrong,
                  status !== 'correct' &&
                    (activeBlank === i
                      ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] text-[color:var(--t1)]'
                      : 'border-dashed border-[color:var(--line2)] bg-transparent text-[color:var(--t2)]'),
                )}
              >
                {filled[i] ?? '____'}
              </button>
            ) : null}
          </span>
        ))}
      </p>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {options.map((option, optionIndex) => {
          const usedAt = filled.indexOf(option);
          const isCorrectPick = status === 'correct' && usedAt >= 0;
          return (
            <motion.button
              key={`${option}-${optionIndex}`}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(option)}
              animate={
                isCorrectPick
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : { scale: 1 }
              }
              transition={settleTransition}
              className={cn(
                cpChipBase,
                isCorrectPick && cpChipCorrect,
                usedAt >= 0 && status === 'wrong' && cpChipWrong,
                usedAt < 0 && cpChipIdle,
                status === 'correct' && usedAt < 0 && cpChipMuted,
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>
    </CheckpointChrome>
  );
}
