'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface PredictThenMeetProps extends InteractionBaseProps {
  traits: string[];
  oftenPrioritizes?: string[];
}

type Guess = 'yes' | 'no' | null;

/**
 * Personality trait content: rep guesses yes/no, then trait is revealed as true
 * (content lists are positive traits for the persona).
 */
export function PredictThenMeet({
  traits,
  oftenPrioritizes = [],
  onComplete,
  onArtifact,
  variant = 'learner',
}: PredictThenMeetProps) {
  const items = useMemo(() => {
    const primary = traits.length ? traits : oftenPrioritizes;
    return primary.length ? primary : ['(No traits in content)'];
  }, [traits, oftenPrioritizes]);

  const [index, setIndex] = useState(0);
  const [guess, setGuess] = useState<Guess>(null);
  const yesCountRef = useRef(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  function submit(choice: 'yes' | 'no') {
    if (guess != null || doneRef.current) return;
    setGuess(choice);
    if (choice === 'yes') yesCountRef.current += 1;
  }

  function next() {
    if (guess == null) return;
    if (index >= items.length - 1) {
      if (doneRef.current) return;
      doneRef.current = true;
      onArtifact?.({
        sourceFormat: 'predict_then_meet',
        content: items.join(' · '),
        label: `Traits (${yesCountRef.current}/${items.length} yes)`,
      });
      onComplete();
      return;
    }
    setIndex((i) => i + 1);
    setGuess(null);
  }

  const trait = items[index];
  const revealed = guess != null;

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <p className="text-sm text-[color:var(--t2)]">
        Does this persona tend to…? ({index + 1}/{items.length})
      </p>

      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
        <p className="text-lg font-semibold text-[color:var(--t1)]">{trait}</p>

        {!revealed ? (
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              className="flex-1 rounded-md bg-[color:var(--blue)] px-3 py-2 text-sm font-medium text-white"
              onClick={() => submit('yes')}
            >
              Yes
            </button>
            <button
              type="button"
              className="flex-1 rounded-md border border-[color:var(--line2)] px-3 py-2 text-sm"
              onClick={() => submit('no')}
            >
              No
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p
              className={cn(
                'text-sm font-medium',
                guess === 'yes' ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
              )}
            >
              {guess === 'yes'
                ? 'Correct — this is a trait for this persona.'
                : 'Actually yes — this is listed for this persona.'}
            </p>
            <button
              type="button"
              className="rounded-md bg-[color:var(--blue)] px-3 py-2 text-sm font-medium text-white"
              onClick={next}
            >
              {index >= items.length - 1 ? 'Done' : 'Next trait'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
