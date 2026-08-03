'use client';

/**
 * Sandbox beat narration — bubble reveal + speechSynthesis.
 * First audible speak() must run inside a user-gesture handler.
 * Speak chains started from a gesture are never cancelled by React Strict Mode remounts.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelSpeech, speakUtterance, warmSpeechVoices } from './sandboxSpeech';

const PAUSE_BETWEEN_MS = 400;
const SILENT_DWELL_MS = 2400;

export function useSandboxBeatNarration(
  beats: string[],
  narrationEnabled: boolean,
  speechUnlocked: boolean,
): {
  activeBeatIndex: number;
  visibleCount: number;
  advance: () => void;
  complete: boolean;
  awaitingGesture: boolean;
  startSpeakingFromGesture: () => void;
} {
  const [activeBeatIndex, setActiveBeatIndex] = useState(-1);
  const [visibleCount, setVisibleCount] = useState(0);
  const cancelRef = useRef(false);
  const indexRef = useRef(0);
  const silentTimerRef = useRef<number | null>(null);
  const speakChainRef = useRef(0);
  const beatsRef = useRef(beats);
  beatsRef.current = beats;
  const beatsKey = beats.join('\u0001');
  /** Beat set currently being spoken from a user gesture — protect from effect cancel. */
  const gesturePlayingKeyRef = useRef<string | null>(null);
  /** After first user-gesture speak this page session, later sections may auto-speak. */
  const hasGesturedRef = useRef(false);

  const list = beatsKey ? beatsKey.split('\u0001').filter(Boolean) : [];
  const complete =
    list.length > 0 &&
    visibleCount >= list.length &&
    activeBeatIndex >= list.length - 1;
  const awaitingGesture =
    narrationEnabled && !speechUnlocked && list.length > 0;

  const clearSilentTimer = () => {
    if (silentTimerRef.current != null) {
      window.clearTimeout(silentTimerRef.current);
      silentTimerRef.current = null;
    }
  };

  const revealAt = useCallback((index: number, total: number) => {
    if (index < 0 || index >= total) return;
    indexRef.current = index;
    setVisibleCount(index + 1);
    setActiveBeatIndex(index);
  }, []);

  const scheduleSilentNext = useCallback(
    (fromIndex: number, total: number) => {
      clearSilentTimer();
      if (fromIndex >= total - 1) return;
      silentTimerRef.current = window.setTimeout(() => {
        if (cancelRef.current) return;
        const next = fromIndex + 1;
        revealAt(next, total);
        scheduleSilentNext(next, total);
      }, SILENT_DWELL_MS);
    },
    [revealAt],
  );

  const runSpeakChain = useCallback(
    (startIndex: number, chainId: number) => {
      const currentList = beatsRef.current.filter(Boolean);
      if (!currentList.length) return;

      const speakAt = (index: number) => {
        if (cancelRef.current || speakChainRef.current !== chainId) return;
        if (index >= currentList.length) {
          setActiveBeatIndex(currentList.length - 1);
          setVisibleCount(currentList.length);
          return;
        }

        const text = currentList[index]?.trim();
        if (!text) {
          speakAt(index + 1);
          return;
        }

        revealAt(index, currentList.length);

        speakUtterance(text, {
          onEnd: () => {
            if (cancelRef.current || speakChainRef.current !== chainId) return;
            window.setTimeout(() => speakAt(index + 1), PAUSE_BETWEEN_MS);
          },
          onError: () => {
            if (cancelRef.current || speakChainRef.current !== chainId) return;
            window.setTimeout(() => speakAt(index + 1), PAUSE_BETWEEN_MS);
          },
        });
      };

      speakAt(startIndex);
    },
    [revealAt],
  );

  /** Must be invoked directly from a click/tap handler. */
  const startSpeakingFromGesture = useCallback(() => {
    warmSpeechVoices();
    const key = beatsRef.current.join('\u0001');
    if (!key) return;

    hasGesturedRef.current = true;
    gesturePlayingKeyRef.current = key;
    cancelRef.current = false;
    clearSilentTimer();

    speakChainRef.current += 1;
    const chainId = speakChainRef.current;

    const total = beatsRef.current.filter(Boolean).length;
    if (total > 0) {
      setVisibleCount(1);
      setActiveBeatIndex(0);
    }

    // Cancel only if something is already queued — then speak synchronously
    // inside this click (required for browser autoplay / speech unlock).
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    ) {
      cancelSpeech();
    }
    runSpeakChain(0, chainId);
  }, [runSpeakChain]);

  const advance = useCallback(() => {
    const total = beatsRef.current.length;
    if (!total) return;
    cancelSpeech();
    clearSilentTimer();
    const target = visibleCount === 0 ? 0 : indexRef.current + 1;
    if (target >= total) return;
    revealAt(target, total);
    if (!narrationEnabled) {
      scheduleSilentNext(target, total);
    }
  }, [narrationEnabled, revealAt, scheduleSilentNext, visibleCount]);

  useEffect(() => {
    warmSpeechVoices();
  }, []);

  useEffect(() => {
    cancelRef.current = false;
    clearSilentTimer();

    if (!list.length) {
      cancelSpeech();
      gesturePlayingKeyRef.current = null;
      setVisibleCount(0);
      setActiveBeatIndex(-1);
      return;
    }

    // Narration on, waiting for tap — show first beat text, do not speak yet
    if (narrationEnabled && !speechUnlocked) {
      revealAt(0, list.length);
      return;
    }

    // Protect in-flight gesture speech from Strict Mode remount cancels
    if (
      narrationEnabled &&
      speechUnlocked &&
      gesturePlayingKeyRef.current === beatsKey
    ) {
      return;
    }

    // Silent mode — pop bubbles on a timer, no audio
    if (!narrationEnabled) {
      cancelSpeech();
      gesturePlayingKeyRef.current = null;
      speakChainRef.current += 1;
      setVisibleCount(0);
      setActiveBeatIndex(-1);
      const pauseTimer = window.setTimeout(() => {
        if (cancelRef.current) return;
        revealAt(0, list.length);
        scheduleSilentNext(0, list.length);
      }, 160);
      return () => {
        cancelRef.current = true;
        window.clearTimeout(pauseTimer);
        clearSilentTimer();
      };
    }

    // Narration on + unlocked, but this beat set wasn't started by gesture.
    // Auto-play only after the user has gestured at least once this session.
    if (!hasGesturedRef.current) {
      revealAt(0, list.length);
      return;
    }

    cancelSpeech();
    speakChainRef.current += 1;
    const chainId = speakChainRef.current;
    setVisibleCount(0);
    setActiveBeatIndex(-1);

    const pauseTimer = window.setTimeout(() => {
      if (cancelRef.current) return;
      gesturePlayingKeyRef.current = beatsKey;
      runSpeakChain(0, chainId);
    }, 120);

    return () => {
      cancelRef.current = true;
      window.clearTimeout(pauseTimer);
      clearSilentTimer();
      // Only cancel if we still own this key (section change / unmount)
      if (gesturePlayingKeyRef.current === beatsKey) {
        cancelSpeech();
        gesturePlayingKeyRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- list from beatsKey
  }, [beatsKey, narrationEnabled, speechUnlocked, revealAt, scheduleSilentNext, runSpeakChain]);

  return {
    activeBeatIndex,
    visibleCount,
    advance,
    complete,
    awaitingGesture,
    startSpeakingFromGesture,
  };
}
