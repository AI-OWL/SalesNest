'use client';

/**
 * Headless auto-narration — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 *
 * Avatar sync contract (only reading + explaining/talking while a chain is live):
 * - onBeatGap        → waiting for audio (first beat or between beats) → reading
 * - onNarrationStart → beat is audible → talking (explaining)
 * - onNarrationEnd   → chain finished, paused, or stopped → idle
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
  onBeatGap,
  onNarrationComplete,
}: {
  beats: string[];
  narrationOn: boolean;
  onSpeakingProgress?: (index: number, total: number) => void;
  onError?: (message: string | null) => void;
  /** Fires when a beat becomes audible (audio play event) → talking. */
  onNarrationStart?: () => void;
  /** Fires on chain end, soft-pause, or stop → idle. */
  onNarrationEnd?: () => void;
  /** Fires between beats while the next line is loading → reading. */
  onBeatGap?: () => void;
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
  const onBeatGapRef = useRef(onBeatGap);
  onBeatGapRef.current = onBeatGap;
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

  // Soft-pause: hold audio; reading until they resume (not idle).
  useEffect(() => {
    setCoachSpeechPaused(narrationPaused);
    if (narrationPaused) {
      onBeatGapRef.current?.();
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

    // Hold reading until the first audio `play` — never flash idle while TTS loads.
    onBeatGapRef.current?.();
    prefetchCoachBeat(beats[0]);
    if (beats[1]) prefetchCoachBeat(beats[1]);

    let cancelled = false;
    let started = false;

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
      onBeatEnd: (index, total) => {
        audibleRef.current = false;
        if (useHatchLearnerPreferencesStore.getState().narrationPaused) return;
        const more = total > 0 && index < total - 1;
        if (more) onBeatGapRef.current?.();
        // Last beat: stay reading until onDone (do not idle here).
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

    return () => {
      cancelled = true;
      if (started) {
        stopCoachSpeech();
        audibleRef.current = false;
        // Remount / next beat list: keep reading. Do not idle.
        onBeatGapRef.current?.();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
