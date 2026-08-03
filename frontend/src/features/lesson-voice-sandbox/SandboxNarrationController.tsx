'use client';

/**
 * Headless auto-narration controller — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 */

import { useEffect, useRef, useState } from 'react';
import {
  onSandboxAudioUnlocked,
  speakBeatsFromUserGesture,
  stopSandboxSpeech,
} from './sandboxSpeakBeats';

export function SandboxNarrationController({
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
    return onSandboxAudioUnlocked(() => {
      if (blockedRef.current && narrationOn && beats.length >= 2) {
        blockedRef.current = false;
        setPlayGeneration((g) => g + 1);
      }
    });
  }, [narrationOn, beats.length]);

  useEffect(() => {
    stopSandboxSpeech();
    onErrorRef.current?.(null);
    blockedRef.current = false;

    if (!narrationOn || beats.length < 2) {
      return;
    }

    const t = window.setTimeout(() => {
      speakBeatsFromUserGesture(beats, {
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
    }, 120);

    return () => {
      window.clearTimeout(t);
      // Do NOT stop speech here on every dep flicker — only when effect re-runs
      // for a real beats/narration change (stop is called at the top of the next run)
      // or on unmount of the whole lesson section.
      stopSandboxSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
