'use client';

/**
 * Headless auto-narration — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 *
 * Avatar sync contract (seamless talking ↔ idle):
 * - onNarrationStart → beat becomes audible (audio `play`) → talking
 * - onNarrationEnd   → beat gap, soft-pause, chain done, or stop → idle
 * - Soft pause holds audio mid-chain and idles the avatar without aborting beats
 */

import { useEffect, useRef, useState } from 'react';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import {
  onCoachAudioUnlocked,
  prefetchCoachBeat,
  setCoachSpeechPaused,
  speakCoachBeats,
  stopCoachSpeech,
} from './speakBeats';

export function CoachNarrationController({
  beats,
  narrationOn,
  onSpeakingProgress,
  onError,
  onNarrationStart,
  onNarrationEnd,
  onNarrationComplete,
}: {
  beats: string[];
  narrationOn: boolean;
  onSpeakingProgress?: (index: number, total: number) => void;
  onError?: (message: string | null) => void;
  /** Fires when a beat becomes audible (audio play event) → talking. */
  onNarrationStart?: () => void;
  /** Fires on beat gaps, soft-pause, chain end, or stop → idle. */
  onNarrationEnd?: () => void;
  /** Fires once when the full beat chain finishes successfully. */
  onNarrationComplete?: () => void;
}) {
  const [playGeneration, setPlayGeneration] = useState(0);
  const beatsKey = beats.join('\u0001');
  const narrationPaused = useHatchLearnerPreferencesStore((s) => s.narrationPaused);
  const onProgressRef = useRef(onSpeakingProgress);
  onProgressRef.current = onSpeakingProgress;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onNarrationStartRef = useRef(onNarrationStart);
  onNarrationStartRef.current = onNarrationStart;
  const onNarrationEndRef = useRef(onNarrationEnd);
  onNarrationEndRef.current = onNarrationEnd;
  const onNarrationCompleteRef = useRef(onNarrationComplete);
  onNarrationCompleteRef.current = onNarrationComplete;
  const blockedRef = useRef(false);
  const audibleRef = useRef(false);

  useEffect(() => {
    return onCoachAudioUnlocked(() => {
      if (blockedRef.current && narrationOn && beats.length >= 1) {
        blockedRef.current = false;
        setPlayGeneration((g) => g + 1);
      }
    });
  }, [narrationOn, beats.length]);

  // Soft-pause: hold audio + idle avatar without aborting the beat chain.
  useEffect(() => {
    setCoachSpeechPaused(narrationPaused);
    if (narrationPaused) {
      // Idle while paused; keep audibleRef so resume can restore talking.
      onNarrationEndRef.current?.();
    } else if (audibleRef.current) {
      onNarrationStartRef.current?.();
    }
  }, [narrationPaused]);

  useEffect(() => {
    onErrorRef.current?.(null);
    blockedRef.current = false;
    audibleRef.current = false;

    if (!narrationOn || beats.length < 1) {
      stopCoachSpeech();
      onNarrationEndRef.current?.();
      return;
    }

    prefetchCoachBeat(beats[0]);
    if (beats[1]) prefetchCoachBeat(beats[1]);

    let cancelled = false;
    let started = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      started = true;
      stopCoachSpeech();
      setCoachSpeechPaused(
        useHatchLearnerPreferencesStore.getState().narrationPaused,
      );
      const ok = speakCoachBeats(beats, {
        onStart: (index, total) => {
          blockedRef.current = false;
          audibleRef.current = true;
          onErrorRef.current?.(null);
          if (!useHatchLearnerPreferencesStore.getState().narrationPaused) {
            onNarrationStartRef.current?.();
          }
          onProgressRef.current?.(index, total);
        },
        onProgress: (index, total) => {
          onProgressRef.current?.(index, total);
        },
        onBeatEnd: () => {
          // Between beats (and while fetching the next) — idle, not frozen-talking.
          audibleRef.current = false;
          if (!useHatchLearnerPreferencesStore.getState().narrationPaused) {
            onNarrationEndRef.current?.();
          }
        },
        onDone: () => {
          audibleRef.current = false;
          onNarrationEndRef.current?.();
          if (!cancelled) onNarrationCompleteRef.current?.();
        },
        onError: (error) => {
          if (error === 'interrupted' || error === 'canceled') return;
          if (/not allowed|play\(\)|blocked/i.test(error)) {
            blockedRef.current = true;
          }
          onErrorRef.current?.(error);
        },
      });
      if (!ok) {
        audibleRef.current = false;
        onNarrationEndRef.current?.();
      }
    }, 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (started) {
        stopCoachSpeech();
        audibleRef.current = false;
        onNarrationEndRef.current?.();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
