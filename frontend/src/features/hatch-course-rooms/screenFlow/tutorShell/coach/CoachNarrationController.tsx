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
}: {
  beats: string[];
  narrationOn: boolean;
  onSpeakingProgress?: (index: number, total: number) => void;
  onError?: (message: string | null) => void;
}) {
  const [playGeneration, setPlayGeneration] = useState(0);
  const beatsKey = beats.join('\u0001');
  const onProgressRef = useRef(onSpeakingProgress);
  onProgressRef.current = onSpeakingProgress;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const blockedRef = useRef(false);

  useEffect(() => {
    return onCoachAudioUnlocked(() => {
      if (blockedRef.current && narrationOn && beats.length >= 2) {
        blockedRef.current = false;
        setPlayGeneration((g) => g + 1);
      }
    });
  }, [narrationOn, beats.length]);

  useEffect(() => {
    stopCoachSpeech();
    onErrorRef.current?.(null);
    blockedRef.current = false;

    if (!narrationOn || beats.length < 2) {
      return;
    }

    // Start TTS fetch immediately so audio is ready after a brief shell settle.
    prefetchCoachBeat(beats[0]);
    if (beats[1]) prefetchCoachBeat(beats[1]);

    // Brief settle for paint; speech begins as soon as first TTS returns (usually ~1–2s).
    const START_DELAY_MS = 300;
    const t = window.setTimeout(() => {
      speakCoachBeats(beats, {
        onStart: (index, total) => {
          blockedRef.current = false;
          onErrorRef.current?.(null);
          onProgressRef.current?.(index, total);
        },
        onProgress: (index, total) => {
          onProgressRef.current?.(index, total);
        },
        onDone: () => undefined,
        onError: (error) => {
          if (error === 'interrupted' || error === 'canceled') return;
          if (/not allowed|play\(\)|blocked/i.test(error)) {
            blockedRef.current = true;
          }
          onErrorRef.current?.(error);
        },
      });
    }, START_DELAY_MS);

    return () => {
      window.clearTimeout(t);
      stopCoachSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
