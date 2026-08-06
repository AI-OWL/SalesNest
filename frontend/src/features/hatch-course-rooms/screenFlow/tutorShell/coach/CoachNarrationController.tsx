'use client';

/**
 * Headless auto-narration — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 *
 * Avatar sync contract:
 * - onNarrationStart → only when a beat becomes audible (audio `play`)
 * - onNarrationEnd → when the full chain finishes, is stopped, or narration turns off
 * - Pause holds audio mid-chain and idles the avatar without aborting beats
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
}: {
  beats: string[];
  narrationOn: boolean;
  onSpeakingProgress?: (index: number, total: number) => void;
  onError?: (message: string | null) => void;
  /** Fires when a beat becomes audible (audio play event). */
  onNarrationStart?: () => void;
  /** Fires when the full beat chain finishes or is stopped. */
  onNarrationEnd?: () => void;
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
        onDone: () => {
          audibleRef.current = false;
          onNarrationEndRef.current?.();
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
        if (audibleRef.current) {
          audibleRef.current = false;
          onNarrationEndRef.current?.();
        } else {
          onNarrationEndRef.current?.();
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
