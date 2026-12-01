'use client';

import { useCallback, useState, type ReactNode } from 'react';
import type { Screen } from './screenFlowTypes';
import {
  CoachPracticeChrome,
  type PracticeCoachStatus,
} from './tutorShell/coach';
import { parentBlockIdOfScreen } from './expandReadLessons';
import { useTutorSessionXpStore } from './tutorShell/tutorSessionXp';
import { AdminContentFallbackStrip } from './checkpoints/AdminContentFallbackStrip';

/**
 * Wraps an activity so the coach frames the task and praises completion.
 * Wrong/correct monitoring is hooked when the activity calls onWrong / onCorrect.
 * onComplete(false) fires the wrong reaction; onComplete() / onComplete(true) fires correct.
 */
export function PracticeActivityHost({
  screen,
  variant = 'learner',
  moduleId,
  onStepComplete,
  reviewLocked = false,
  contentReviewMode = false,
  children,
}: {
  screen: Screen;
  variant?: 'learner' | 'admin';
  contentReviewMode?: boolean;
  moduleId?: string;
  onStepComplete: () => void;
  reviewLocked?: boolean;
  children: (helpers: {
    onComplete: (passed?: boolean) => void;
    onWrong: (choice?: string) => void;
    onCorrect: (choice?: string) => void;
  }) => ReactNode;
}) {
  const awardCorrect = useTutorSessionXpStore((s) => s.awardCorrect);
  const recordWrong = useTutorSessionXpStore((s) => s.recordWrong);
  const [status, setStatus] = useState<PracticeCoachStatus>('idle');
  const [reactionKey, setReactionKey] = useState(0);
  const [choice, setChoice] = useState('');
  const payload =
    screen.payload && typeof screen.payload === 'object' && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : {};

  const bumpReaction = useCallback((next: PracticeCoachStatus) => {
    setStatus(next);
    setReactionKey((k) => k + 1);
  }, []);

  const onComplete = useCallback(
    (passed?: boolean) => {
      if (reviewLocked) {
        onStepComplete();
        return;
      }
      if (passed === false) {
        bumpReaction('wrong');
      } else {
        setStatus((s) => (s === 'correct' || s === 'done' ? s : 'correct'));
        setReactionKey((k) => k + 1);
      }
      onStepComplete();
    },
    [bumpReaction, onStepComplete, reviewLocked],
  );

  const onWrong = useCallback((picked?: string) => {
    if (reviewLocked) return;
    if (picked?.trim()) setChoice(picked.trim());
    recordWrong();
    bumpReaction('wrong');
  }, [bumpReaction, recordWrong, reviewLocked]);

  const onCorrect = useCallback((picked?: string) => {
    if (reviewLocked) return;
    if (picked?.trim()) setChoice(picked.trim());
    awardCorrect();
    bumpReaction('correct');
  }, [awardCorrect, bumpReaction, reviewLocked]);

  const showReviewStrip = contentReviewMode || variant === 'admin';

  return (
    <CoachPracticeChrome
      variant={variant}
      moduleId={moduleId}
      blockId={parentBlockIdOfScreen(screen) ?? screen.id}
      blockType={screen.type}
      payload={payload}
      status={status}
      reactionKey={reactionKey}
      choice={choice}
    >
      {showReviewStrip ? <AdminContentFallbackStrip payload={payload} /> : null}
      {children({ onComplete, onWrong, onCorrect })}
    </CoachPracticeChrome>
  );
}
