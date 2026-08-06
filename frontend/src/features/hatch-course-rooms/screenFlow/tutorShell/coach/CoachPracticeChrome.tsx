'use client';

/**
 * Shared coach chrome for checkpoints and activities:
 * - always shows the mascot tutor on learner screens
 * - frames the task with voice when narration is on
 * - reacts when status becomes wrong / correct / done
 * - wrong/correct Rive fires first; guide/praise TTS follows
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

/** Let the Rive wrong/correct clip play before coach guidance TTS. */
const REACTION_BEFORE_VOICE_MS = 900;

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
  /** Bumped on every answer so repeat wrongs re-fire Rive triggers. */
  reactionKey = 0,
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
  reactionKey?: number;
}) {
  void moduleId;
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  /** Mascot on for learners — never on module assessment surfaces. */
  const isAssessment =
    blockType === 'module_assessment' || blockType === 'module_assessment_report';
  const showTutor = variant === 'learner' && !isAssessment;
  const voiceOn = showTutor && narrationEnabled;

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
  const [avatarReactionKey, setAvatarReactionKey] = useState(0);
  const lastStatusRef = useRef<PracticeCoachStatus>('idle');
  const lastReactionKeyRef = useRef(0);
  const speakingRef = useRef(false);
  const reactingRef = useRef(false);
  const voiceDelayRef = useRef<number | null>(null);
  const framingKey = resolved.framing.join('\u0001');
  const onWrongKey = resolved.onWrong.join('\u0001');
  const onCorrectKey = resolved.onCorrect.join('\u0001');

  const clearVoiceDelay = () => {
    if (voiceDelayRef.current != null) {
      window.clearTimeout(voiceDelayRef.current);
      voiceDelayRef.current = null;
    }
  };

  const finishAvatarReaction = () => {
    reactingRef.current = false;
    setAvatarState(speakingRef.current ? 'talking' : 'idle');
  };

  const fireAvatar = (next: 'correct' | 'wrong') => {
    reactingRef.current = true;
    speakingRef.current = false;
    // Stop framing TTS so isTalking cannot block the Rive trigger.
    stopCoachSpeech();
    // Drop current beats so CoachNarrationController cleans up and does not
    // immediately restart framing under the reaction.
    setVoiceBeats([]);
    setActiveBeatIndex(0);
    setAvatarState(next);
    setAvatarReactionKey((k) => k + 1);
  };

  const speakAfterReaction = (beats: string[]) => {
    clearVoiceDelay();
    if (!voiceOn || beats.length < 1) return;
    unlockCoachAudio();
    voiceDelayRef.current = window.setTimeout(() => {
      voiceDelayRef.current = null;
      if (beats[0]) prefetchCoachBeat(beats[0]);
      if (beats[1]) prefetchCoachBeat(beats[1]);
      setVoiceBeats(beats);
      setActiveBeatIndex(0);
    }, REACTION_BEFORE_VOICE_MS);
  };

  // Reset framing when the practice screen identity / beats change.
  useEffect(() => {
    clearVoiceDelay();
    lastStatusRef.current = 'idle';
    lastReactionKeyRef.current = 0;
    reactingRef.current = false;
    speakingRef.current = false;
    setVoiceBeats(resolved.framing);
    setActiveBeatIndex(0);
    setSpeechError(null);
    setAvatarState('idle');
    if (voiceOn && resolved.framing[0]) {
      prefetchCoachBeat(resolved.framing[0]);
      if (resolved.framing[1]) prefetchCoachBeat(resolved.framing[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- framing via framingKey
  }, [framingKey, blockId, blockType]);

  useEffect(() => {
    if (!voiceOn || !resolved.framing[0]) return;
    if (reactingRef.current) return;
    prefetchCoachBeat(resolved.framing[0]);
    if (resolved.framing[1]) prefetchCoachBeat(resolved.framing[1]);
  }, [voiceOn, framingKey, resolved.framing]);

  // React to answer status — avatar first; voice after the reaction window.
  useEffect(() => {
    if (!showTutor) return;

    const statusChanged = status !== lastStatusRef.current;
    const reactionBumped =
      reactionKey !== lastReactionKeyRef.current && reactionKey > 0;
    if (!statusChanged && !reactionBumped) return;

    lastStatusRef.current = status;
    lastReactionKeyRef.current = reactionKey;

    // pulseCheckpointOutcome briefly sets idle — ignore so we don't clear the reaction.
    if (status === 'idle') return;

    if (status === 'wrong') {
      fireAvatar('wrong');
      speakAfterReaction(resolved.onWrong);
      return;
    }
    if (status === 'correct' || status === 'done') {
      fireAvatar('correct');
      speakAfterReaction(resolved.onCorrect);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reaction beats via keys
  }, [status, reactionKey, showTutor, voiceOn, onWrongKey, onCorrectKey]);

  useEffect(() => {
    return () => {
      clearVoiceDelay();
      stopCoachSpeech();
    };
  }, [blockId]);

  return (
    <div
      className="relative w-full pb-[calc(4.75rem+7.5rem+env(safe-area-inset-bottom,0px))]"
      data-coach-practice={blockType || 'practice'}
    >
      {children}

      {showTutor ? (
        <>
          {voiceOn && voiceBeats.length >= 1 ? (
            <CoachNarrationController
              beats={voiceBeats}
              narrationOn={voiceOn}
              onSpeakingProgress={(index) => setActiveBeatIndex(index)}
              onError={setSpeechError}
              onNarrationStart={() => {
                speakingRef.current = true;
                // Never stomp an in-flight wrong/correct clip with talking.
                setAvatarState((s) => {
                  if (reactingRef.current || s === 'wrong' || s === 'correct') {
                    return s;
                  }
                  return 'talking';
                });
              }}
              onNarrationEnd={() => {
                speakingRef.current = false;
                setAvatarState((s) => {
                  if (reactingRef.current || s === 'correct' || s === 'wrong') {
                    return s;
                  }
                  return 'idle';
                });
              }}
            />
          ) : null}
          <CoachDock
            beats={voiceOn ? voiceBeats : []}
            activeBeatIndex={voiceOn ? activeBeatIndex : -1}
            speechError={voiceOn ? speechError : null}
            avatarState={avatarState}
            avatarReactionKey={avatarReactionKey}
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
