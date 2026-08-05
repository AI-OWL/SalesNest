'use client';

/**
 * Headless auto-narration — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 */

import { useEffect, useRef, useState } from 'react';
import {
  onCoachAudioUnlocked,
  prefetchCoachBeat,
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
  /** Fires when a beat becomes audible (audio play). */
  onNarrationStart?: () => void;
  /** Fires when the full beat chain finishes or is stopped. */
  onNarrationEnd?: () => void;
}) {
  const [playGeneration, setPlayGeneration] = useState(0);
  const beatsKey = beats.join('\u0001');
  const onProgressRef = useRef(onSpeakingProgress);
  onProgressRef.current = onSpeakingProgress;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onNarrationStartRef = useRef(onNarrationStart);
  onNarrationStartRef.current = onNarrationStart;
  const onNarrationEndRef = useRef(onNarrationEnd);
  onNarrationEndRef.current = onNarrationEnd;
  const blockedRef = useRef(false);

  useEffect(() => {
    return onCoachAudioUnlocked(() => {
      if (blockedRef.current && narrationOn && beats.length >= 1) {
        blockedRef.current = false;
        setPlayGeneration((g) => g + 1);
      }
    });
  }, [narrationOn, beats.length]);

  useEffect(() => {
    onErrorRef.current?.(null);
    blockedRef.current = false;

    console.log('[coach-tts]', 'controller.effect', {
      narrationOn,
      beatCount: beats.length,
      playGeneration,
      previews: beats.slice(0, 3).map((b) => b.replace(/\s+/g, ' ').trim().slice(0, 40)),
    });

    if (!narrationOn || beats.length < 1) {
      console.log('[coach-tts]', 'controller.skip', {
        reason: !narrationOn ? 'narration_off' : 'no_beats',
        narrationOn,
        beatCount: beats.length,
      });
      stopCoachSpeech();
      onNarrationEndRef.current?.();
      return;
    }

    // Prefetch immediately so TTS is in-flight while we wait out Strict Mode /
    // sibling effect races.
    prefetchCoachBeat(beats[0]);
    if (beats[1]) prefetchCoachBeat(beats[1]);

    let cancelled = false;
    let started = false;

    // Defer start: React Strict Mode mount→cleanup→remount would otherwise
    // stopCoachSpeech() the chain we just kicked. Parent mount effects also
    // used to race and kill audio; a short defer keeps playback stable.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      started = true;
      stopCoachSpeech();
      const ok = speakCoachBeats(beats, {
        onStart: (index, total) => {
          blockedRef.current = false;
          onErrorRef.current?.(null);
          onNarrationStartRef.current?.();
          onProgressRef.current?.(index, total);
        },
        onProgress: (index, total) => {
          onProgressRef.current?.(index, total);
        },
        onDone: () => {
          onNarrationEndRef.current?.();
        },
        onError: (error) => {
          console.warn('[coach-tts]', 'controller.onError', error);
          if (error === 'interrupted' || error === 'canceled') return;
          if (/not allowed|play\(\)|blocked/i.test(error)) {
            blockedRef.current = true;
          }
          onErrorRef.current?.(error);
        },
      });
      console.log('[coach-tts]', 'controller.speak_called', { started: ok });
    }, 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (started) {
        console.log('[coach-tts]', 'controller.cleanup_stop');
        stopCoachSpeech();
        onNarrationEndRef.current?.();
      } else {
        console.log('[coach-tts]', 'controller.cleanup_skip_stop');
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
