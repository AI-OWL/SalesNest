'use client';

/**
 * Headless auto-narration controller — stays mounted when the tutor panel opens
 * so opening chat does not kill voice.
 *
 * Avatar sync: onNarrationStart only on audio play; onNarrationEnd when chain ends/stops.
 * Pause holds audio mid-chain and idles the avatar without aborting beats.
 */

import { useEffect, useRef, useState } from 'react';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import {
  onSandboxAudioUnlocked,
  setSandboxSpeechPaused,
  speakBeatsFromUserGesture,
  stopSandboxSpeech,
} from './sandboxSpeakBeats';

export function SandboxNarrationController({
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
  onNarrationStart?: () => void;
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
    return onSandboxAudioUnlocked(() => {
      if (blockedRef.current && narrationOn && beats.length >= 2) {
        blockedRef.current = false;
        setPlayGeneration((g) => g + 1);
      }
    });
  }, [narrationOn, beats.length]);

  useEffect(() => {
    setSandboxSpeechPaused(narrationPaused);
    if (narrationPaused) {
      onNarrationEndRef.current?.();
    } else if (audibleRef.current) {
      onNarrationStartRef.current?.();
    }
  }, [narrationPaused]);

  useEffect(() => {
    stopSandboxSpeech();
    onErrorRef.current?.(null);
    blockedRef.current = false;
    if (audibleRef.current) {
      audibleRef.current = false;
      onNarrationEndRef.current?.();
    }

    if (!narrationOn || beats.length < 2) {
      onNarrationEndRef.current?.();
      return;
    }

    const t = window.setTimeout(() => {
      setSandboxSpeechPaused(
        useHatchLearnerPreferencesStore.getState().narrationPaused,
      );
      speakBeatsFromUserGesture(beats, {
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
          audibleRef.current = false;
          if (!useHatchLearnerPreferencesStore.getState().narrationPaused) {
            onNarrationEndRef.current?.();
          }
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
    }, 120);

    return () => {
      window.clearTimeout(t);
      stopSandboxSpeech();
      if (audibleRef.current) {
        audibleRef.current = false;
        onNarrationEndRef.current?.();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- beats via beatsKey
  }, [beatsKey, narrationOn, playGeneration]);

  return null;
}
