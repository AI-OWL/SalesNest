'use client';

/**
 * Shared coach chrome for checkpoints and activities:
 * - frames the task on enter
 * - reacts when status becomes wrong / correct / done
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { CoachDock } from './CoachDock';
import { CoachNarrationController } from './CoachNarrationController';
import type { TutorAvatarState } from './TutorAvatar';
import {
  unlockCoachAudio,
  stopCoachSpeech,
  prefetchCoachBeat,
} from './speakBeats';
import { resolvePracticeCoachBeats } from './practiceCoachBeats';

export type PracticeCoachStatus = 'idle' | 'wrong' | 'correct' | 'done';

export function CoachPracticeChrome({
  children,
  variant = 'learner',
  moduleId,
  blockId,
  blockType,
  payload,
  title,
  instruction,
  status = 'idle',
}: {
  children: ReactNode;
  variant?: 'learner' | 'admin';
  moduleId?: string;
  blockId?: string;
  blockType?: string;
  payload?: Record<string, unknown> | null;
  title?: string;
  instruction?: string;
  status?: PracticeCoachStatus;
}) {
  void moduleId;
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const coachOn = variant === 'learner' && narrationEnabled;

  const resolved = useMemo(
    () =>
      resolvePracticeCoachBeats({
        blockType,
        payload,
        title,
        instruction,
      }),
    [blockType, payload, title, instruction],
  );

  const [voiceBeats, setVoiceBeats] = useState(resolved.framing);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [avatarState, setAvatarState] = useState<TutorAvatarState>('idle');
  const lastStatusRef = useRef<PracticeCoachStatus>('idle');
  const speakingRef = useRef(false);
  const framingKey = resolved.framing.join('\u0001');
  const onWrongKey = resolved.onWrong.join('\u0001');
  const onCorrectKey = resolved.onCorrect.join('\u0001');

  const finishAvatarReaction = () => {
    setAvatarState(speakingRef.current ? 'talking' : 'idle');
  };

  // Reset framing when the practice screen identity / beats change.
  useEffect(() => {
    lastStatusRef.current = 'idle';
    setVoiceBeats(resolved.framing);
    setActiveBeatIndex(0);
    setSpeechError(null);
    setAvatarState('idle');
    if (coachOn && resolved.framing[0]) {
      prefetchCoachBeat(resolved.framing[0]);
      if (resolved.framing[1]) prefetchCoachBeat(resolved.framing[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- framing via framingKey
  }, [framingKey, blockId, blockType, coachOn]);

  // React to answer status — monitor like a coach.
  useEffect(() => {
    if (!coachOn) return;
    if (status === lastStatusRef.current) return;
    const prev = lastStatusRef.current;
    lastStatusRef.current = status;

    if (status === 'wrong') {
      unlockCoachAudio();
      stopCoachSpeech();
      setVoiceBeats(resolved.onWrong);
      setActiveBeatIndex(0);
      setAvatarState('wrong');
      return;
    }
    if (status === 'correct' || status === 'done') {
      if (prev === 'correct' || prev === 'done') return;
      unlockCoachAudio();
      stopCoachSpeech();
      setVoiceBeats(resolved.onCorrect);
      setActiveBeatIndex(0);
      setAvatarState('celebrate');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reaction beats via keys
  }, [status, coachOn, onWrongKey, onCorrectKey]);

  useEffect(() => {
    return () => {
      stopCoachSpeech();
    };
  }, [blockId]);

  return (
    <div
      className="relative w-full pb-[calc(4.75rem+7.5rem+env(safe-area-inset-bottom,0px))]"
      data-coach-practice={blockType || 'practice'}
    >
      {children}

      {coachOn && voiceBeats.length >= 1 ? (
        <>
          <CoachNarrationController
            beats={voiceBeats}
            narrationOn={coachOn}
            onSpeakingProgress={(index) => setActiveBeatIndex(index)}
            onError={setSpeechError}
            onNarrationStart={() => {
              speakingRef.current = true;
              // Don't clobber a one-shot reaction mid-play.
              setAvatarState((s) =>
                s === 'wrong' || s === 'celebrate' ? s : 'talking',
              );
            }}
            onNarrationEnd={() => {
              speakingRef.current = false;
              setAvatarState((s) =>
                s === 'celebrate' || s === 'wrong' ? s : 'idle',
              );
            }}
          />
          <CoachDock
            beats={voiceBeats}
            activeBeatIndex={activeBeatIndex}
            speechError={speechError}
            avatarState={avatarState}
            onCelebrateComplete={finishAvatarReaction}
            onOpenChat={() => {
              unlockCoachAudio();
            }}
          />
        </>
      ) : null}
    </div>
  );
}
