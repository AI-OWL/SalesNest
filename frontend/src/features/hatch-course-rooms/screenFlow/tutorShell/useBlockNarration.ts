'use client';

import { useEffect } from 'react';

/**
 * One-way lesson narration via browser speechSynthesis (not LiveKit).
 * Cancels prior utterance when the block text or toggle changes.
 */
export function useBlockNarration(text: string, enabled: boolean) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    window.speechSynthesis.cancel();

    const trimmed = text.trim();
    if (!enabled || !trimmed) {
      return;
    }

    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);

    return () => {
      window.speechSynthesis.cancel();
    };
  }, [text, enabled]);
}
