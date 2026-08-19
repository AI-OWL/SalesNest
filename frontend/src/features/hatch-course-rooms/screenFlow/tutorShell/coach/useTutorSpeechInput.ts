'use client';

/**
 * Browser speech-to-text for tutor Q&A (push-to-talk / voice conversation).
 * Uses Web Speech API — Chrome + Safari. Falls back to unsupported when missing.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function tutorSpeechInputSupported(): boolean {
  return getSpeechRecognitionCtor() != null;
}

export function useTutorSpeechInput(opts: {
  /** Called with a final transcript ready to send to the tutor. */
  onFinal: (text: string) => void;
  /** Interim text shown in the input while listening. */
  onInterim?: (text: string) => void;
  enabled?: boolean;
}) {
  const { onFinal, onInterim, enabled = true } = opts;
  const onFinalRef = useRef(onFinal);
  const onInterimRef = useRef(onInterim);
  onFinalRef.current = onFinal;
  onInterimRef.current = onInterim;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantListeningRef = useRef(false);
  const [listening, setListening] = useState(false);
  const [supported] = useState(() => tutorSpeechInputSupported());
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    setListening(false);
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.stop();
    } catch {
      try {
        rec.abort();
      } catch {
        /* noop */
      }
    }
    recognitionRef.current = null;
  }, []);

  const start = useCallback(() => {
    if (!enabled) return false;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('Voice input isn’t supported in this browser. Type your question instead.');
      return false;
    }

    stop();
    setError(null);
    wantListeningRef.current = true;

    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      let interim = '';
      let finalText = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const piece = ev.results[i]?.[0]?.transcript ?? '';
        if (ev.results[i]?.isFinal) finalText += piece;
        else interim += piece;
      }
      const live = (finalText || interim).trim();
      if (live) onInterimRef.current?.(live);
      if (finalText.trim()) {
        wantListeningRef.current = false;
        onFinalRef.current(finalText.trim());
      }
    };

    rec.onerror = (ev) => {
      const code = ev.error || 'error';
      if (code === 'aborted' || code === 'no-speech') {
        setListening(false);
        return;
      }
      if (code === 'not-allowed') {
        setError('Microphone permission denied. Allow mic access to talk to the tutor.');
      } else {
        setError('Couldn’t hear that. Tap the mic and try again.');
      }
      wantListeningRef.current = false;
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      // Auto-restart only if we still want to listen (e.g. no final yet / brief pause).
      if (wantListeningRef.current) {
        window.setTimeout(() => {
          if (!wantListeningRef.current) return;
          start();
        }, 120);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setListening(true);
      return true;
    } catch {
      setError('Couldn’t start the microphone. Tap again.');
      wantListeningRef.current = false;
      setListening(false);
      return false;
    }
  }, [enabled, stop]);

  const toggle = useCallback(() => {
    if (listening || wantListeningRef.current) {
      stop();
      return false;
    }
    return start();
  }, [listening, start, stop]);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  useEffect(() => {
    if (!enabled && (listening || wantListeningRef.current)) stop();
  }, [enabled, listening, stop]);

  return {
    supported,
    listening,
    error,
    start,
    stop,
    toggle,
    clearError: () => setError(null),
  };
}
