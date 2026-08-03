'use client';

/**
 * Sandbox hook: resolve spoken coach beats for the current section.
 */

import { useEffect, useState } from 'react';
import {
  fetchSandboxSpokenBeats,
  peekSpokenBeats,
  spokenScriptCacheKey,
} from './sandboxSpokenScriptApi';

export type SpokenScriptSectionInput = {
  lessonId: string;
  lessonTitle?: string;
  sectionIndex: number;
  heading: string;
  body: string;
  items?: string[];
};

export function useSandboxSpokenScript(input: SpokenScriptSectionInput | null): {
  beats: string[];
  /** Joined fallback for legacy display */
  spokenScript: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  cacheKey: string | null;
} {
  const cacheKey = input
    ? spokenScriptCacheKey(
        input.lessonId,
        input.sectionIndex,
        input.heading,
        input.body,
      )
    : null;

  const [beats, setBeats] = useState<string[]>(() =>
    cacheKey ? peekSpokenBeats(cacheKey) ?? [] : [],
  );
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(() =>
    cacheKey && peekSpokenBeats(cacheKey) ? 'ready' : 'idle',
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!input || !cacheKey) {
      setBeats([]);
      setStatus('idle');
      setError(null);
      return;
    }

    const cached = peekSpokenBeats(cacheKey);
    if (cached) {
      setBeats(cached);
      setStatus('ready');
      setError(null);
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setError(null);

    const { items, lessonTitle, heading, body } = input;

    void (async () => {
      try {
        const next = await fetchSandboxSpokenBeats({
          cacheKey,
          heading,
          body,
          items,
          lessonTitle,
        });
        if (cancelled) return;
        setBeats(next);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        setBeats([]);
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Generation failed');
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cacheKey covers content identity
  }, [cacheKey]);

  const peeked = cacheKey ? peekSpokenBeats(cacheKey) : null;
  const resolved = peeked ?? beats;
  const ready = resolved.length >= 2;

  return {
    beats: resolved,
    spokenScript: ready ? resolved.join(' ') : null,
    status: ready ? 'ready' : status,
    error,
    cacheKey,
  };
}
