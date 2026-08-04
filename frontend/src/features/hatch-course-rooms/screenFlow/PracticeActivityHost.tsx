'use client';

import { useCallback, useState, type ReactNode } from 'react';
import type { Screen } from './screenFlowTypes';
import {
  CoachPracticeChrome,
  type PracticeCoachStatus,
} from './tutorShell/coach';

/**
 * Wraps an activity so the coach frames the task and praises completion.
 * Wrong-answer monitoring is hooked when the activity calls onWrong via the
 * optional reportWrong helper (wired from ScreenContent where available).
 */
export function PracticeActivityHost({
  screen,
  variant = 'learner',
  moduleId,
  onStepComplete,
  children,
}: {
  screen: Screen;
  variant?: 'learner' | 'admin';
  moduleId?: string;
  onStepComplete: () => void;
  children: (helpers: {
    onComplete: () => void;
    onWrong?: () => void;
    onCorrect?: () => void;
  }) => ReactNode;
}) {
  const [status, setStatus] = useState<PracticeCoachStatus>('idle');
  const payload =
    screen.payload && typeof screen.payload === 'object' && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : {};

  const onComplete = useCallback(() => {
    setStatus((s) => (s === 'correct' || s === 'done' ? s : 'correct'));
    onStepComplete();
  }, [onStepComplete]);

  const onWrong = useCallback(() => {
    setStatus('wrong');
  }, []);

  const onCorrect = useCallback(() => {
    setStatus('correct');
  }, []);

  return (
    <CoachPracticeChrome
      variant={variant}
      moduleId={moduleId}
      blockId={screen.id}
      blockType={screen.type}
      payload={payload}
      status={status}
    >
      {children({ onComplete, onWrong, onCorrect })}
    </CoachPracticeChrome>
  );
}
